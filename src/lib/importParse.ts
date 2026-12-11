/**
 * CSV / Excel 匯入的解析邏輯(純函式,與 UI 無關,便於測試)。
 * 輸入為 xlsx sheet_to_json({ header: 1 }) 的二維字串陣列,第一列為表頭。
 */
import type { StockItem, StockSector, CashFlowItem, AssetCategory, AssetItem } from '../types';
import { platformOf } from './stockPortfolio';
import { isValidSymbol } from './symbolValidation';

export type ImportType = 'stocks' | 'assets' | 'income' | 'expense';

export type ParsedStock = Omit<StockItem, 'id'>;

export type ParsedAsset = {
  categoryId: string;
  categoryTitle: string;
  item: Omit<AssetItem, 'id'>;
};

export type ParsedCashflow = Omit<CashFlowItem, 'id'>;

export type ValidRow<T> = { valid: true; data: T };
export type InvalidRow = { valid: false; data: Record<string, string>; reason: string };
export type ParsedRow<T> = ValidRow<T> | InvalidRow;

export type ParseResult<T> = {
  rows: ParsedRow<T>[];
  validCount: number;
  invalidCount: number;
};

/** 去除空白列與表頭,並把每格轉成去空白字串;欄數不足的列以空字串補齊 */
function dataRows(rows: unknown[][], width: number): string[][] {
  return rows.slice(1)
    .map(r => {
      const cells = r.map(c => String(c ?? '').trim());
      while (cells.length < width) cells.push('');
      return cells;
    })
    .filter(r => r.some(c => c));
}

function summarize<T>(parsed: ParsedRow<T>[]): ParseResult<T> {
  const validCount = parsed.filter(r => r.valid).length;
  return { rows: parsed, validCount, invalidCount: parsed.length - validCount };
}

const VALID_SECTORS: StockSector[] = [
  '科技', '金融', '醫療', '消費', '工業', '能源', '原物料', '房地產', '公用事業', '通訊', '其他',
];

/** 去掉千分位、貨幣符號與空白後轉成數字;空字串或無法辨識為 NaN */
function toNumber(raw: string): number {
  const cleaned = raw.replace(/NT\$|[$,\s]/gi, '');
  return cleaned ? Number(cleaned) : NaN;
}

/**
 * 匯入檔的代號轉成報價用代號。Excel 會把 0050 存成 50、00878 存成 878,先補回開頭的 0;
 * 純數字(或數字 + 一個字母,例如 00679B)視為台股並補上 .TW。上櫃股票需自行填 .TWO。
 */
export function normalizeImportedSymbol(raw: string): string {
  const s = raw.trim().toUpperCase();
  const code = /^\d{1,2}$/.test(s) ? s.padStart(4, '0') : /^\d{3}$/.test(s) ? `00${s}` : s;
  return /^\d{4,6}[A-Z]?$/.test(code) ? `${code}.TW` : code;
}

/** 日期轉成 YYYY-MM-DD:接受 2023-1-5、2023/1/5 與 Excel 日期序號;無法辨識為 undefined */
function toIsoDate(raw: string): string | undefined {
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    // Excel 序號:25569 = 1970-01-01
    return new Date((Math.floor(Number(raw)) - 25569) * 86_400_000).toISOString().slice(0, 10);
  }
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  if (!m) return undefined;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // 2 月 31 日這類不存在的日期會被順延或無效
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

type StockField = 'symbol' | 'shares' | 'avgCost' | 'totalCost' | 'platform' | 'collateral' | 'sector' | 'notes' | 'purchaseDate';

/** 標題列可用的欄位名稱(比對前去掉括號說明與空白) */
const STOCK_HEADERS: Record<StockField, string[]> = {
  symbol: ['代號', '股票代號', '證券代號', '商品代號', 'symbol'],
  shares: ['股數', '持有股數', '庫存股數', '目前股數', 'shares'],
  avgCost: ['平均成本', '每股平均成本', '均價', '成本均價', '成交均價', '平均買價'],
  totalCost: ['總成本', '成本總額', '付出成本', '投資成本'],
  platform: ['平台', '券商', '證券戶'],
  collateral: ['質押股數'],
  sector: ['產業'],
  notes: ['備注', '備註'],
  purchaseDate: ['購買日期', '買入日期', '買進日期'],
};

/** 標題列沒有「代號」和「股數」時,依範本的欄位順序讀取 */
const STOCK_TEMPLATE_COLUMNS: Partial<Record<StockField, number>> = {
  symbol: 0, shares: 2, avgCost: 3, platform: 4, collateral: 5, sector: 6, notes: 7, purchaseDate: 8,
};

function stockColumns(header: unknown[]): Partial<Record<StockField, number>> {
  const titles = header.map(h => String(h ?? '').replace(/[（(].*?[）)]/g, '').replace(/\s/g, '').toLowerCase());
  const columns: Partial<Record<StockField, number>> = {};
  for (const field of Object.keys(STOCK_HEADERS) as StockField[]) {
    const i = titles.findIndex(t => STOCK_HEADERS[field].includes(t));
    if (i >= 0) columns[field] = i;
  }
  return columns.symbol !== undefined && columns.shares !== undefined ? columns : STOCK_TEMPLATE_COLUMNS;
}

/** 檔案的「平均成本」是每股價格;StockItem.avgCost 存的是總成本,在這裡換算 */
export function parseStocks(rows: unknown[][]): ParseResult<ParsedStock> {
  const columns = stockColumns(rows[0] ?? []);
  const parsed: ParsedRow<ParsedStock>[] = dataRows(rows, 9).map(row => {
    const cell = (field: StockField) => {
      const i = columns[field];
      return i === undefined ? '' : row[i] ?? '';
    };
    const totalCostRaw = cell('totalCost');
    const costRaw = totalCostRaw || cell('avgCost');
    const raw = { symbol: cell('symbol'), shares: cell('shares'), avgCost: costRaw };
    if (!raw.symbol) return { valid: false, data: raw, reason: '代號為必填' };
    const symbol = normalizeImportedSymbol(raw.symbol);
    if (!isValidSymbol(symbol)) return { valid: false, data: raw, reason: '代號格式錯誤' };
    const shares = toNumber(raw.shares);
    if (isNaN(shares) || shares < 0)
      return { valid: false, data: raw, reason: '股數格式錯誤' };
    const cost = costRaw ? toNumber(costRaw) : 0;
    if (isNaN(cost)) return { valid: false, data: raw, reason: totalCostRaw ? '總成本格式錯誤' : '平均成本格式錯誤' };
    const collateralShares = toNumber(cell('collateral'));
    const sector = cell('sector') as StockSector;
    return {
      valid: true,
      data: {
        symbol, shares,
        avgCost: totalCostRaw ? cost : Math.round(cost * shares * 100) / 100,
        platform: cell('platform') || undefined,
        // 擔保股數不可超過持股數
        collateralShares: collateralShares >= 0 ? Math.min(collateralShares, shares) : undefined,
        sector: VALID_SECTORS.includes(sector) ? sector : undefined,
        notes: cell('notes') || undefined,
        purchaseDate: toIsoDate(cell('purchaseDate')),
      },
    };
  });
  return summarize(parsed);
}

export function parseAssets(rows: unknown[][], categories: AssetCategory[]): ParseResult<ParsedAsset> {
  const parsed: ParsedRow<ParsedAsset>[] = dataRows(rows, 3).map(row => {
    const [categoryTitle, name, amountRaw] = row;
    const raw = { categoryTitle, name, amount: amountRaw };
    if (!categoryTitle) return { valid: false, data: raw, reason: '類別為必填' };
    if (!name)          return { valid: false, data: raw, reason: '名稱為必填' };
    const amount = toNumber(amountRaw);
    if (isNaN(amount) || amount < 0)
      return { valid: false, data: raw, reason: '金額格式錯誤' };
    const category = categories.find(c => c.title === categoryTitle);
    if (!category)
      return { valid: false, data: raw, reason: `類別「${categoryTitle}」不存在` };
    return {
      valid: true,
      data: { categoryId: category.id, categoryTitle: category.title, item: { name, amount } },
    };
  });
  return summarize(parsed);
}

export function parseCashflow(rows: unknown[][], type: 'income' | 'expense'): ParseResult<ParsedCashflow> {
  const parsed: ParsedRow<ParsedCashflow>[] = dataRows(rows, 5).map(row => {
    const [rowType, name, amountRaw, category, recurringRaw] = row;
    const raw = { type: rowType, name, amount: amountRaw };
    if (rowType !== type) return { valid: false, data: raw, reason: `類型須為「${type}」` };
    if (!name)            return { valid: false, data: raw, reason: '名稱為必填' };
    const amount = toNumber(amountRaw);
    if (isNaN(amount) || amount < 0)
      return { valid: false, data: raw, reason: '金額格式錯誤' };
    const isRecurring = recurringRaw.toLowerCase() !== 'false';
    return {
      valid: true,
      data: {
        name, amount,
        category: category || '',
        isRecurring,
      },
    };
  });
  return summarize(parsed);
}

export const CSV_TEMPLATES: Record<ImportType, string> = {
  stocks:  '代號,名稱,股數,平均成本（每股）,平台,質押股數,產業,備注,購買日期\n2330.TW,台積電,2000,600,元大,500,科技,,2023-01-15\nAAPL,Apple,100,150,,,科技,,\n',
  assets:  '類別,名稱,金額\n流動資金,銀行活存,300000\n投資,台股基金,100000\n固定資產,自用住宅,1200000\n',
  income:  '類型,名稱,金額,類別,週期性,月預算\nincome,薪資收入,80000,Salary,true,\nincome,兼職收入,20000,Freelance,true,\n',
  expense: '類型,名稱,金額,類別,週期性,月預算\nexpense,房租,20000,Housing,true,25000\nexpense,伙食費,15000,Food,true,\n',
};

// ─── 套用匯入結果 ──────────────────────────────────────────────────────────────

/** 取出解析結果中的有效資料 */
export function validRowsOf<T>(result: ParseResult<T>): T[] {
  return result.rows.filter((r): r is ValidRow<T> => r.valid).map(r => r.data);
}

/** 檔案內同代號、同證券戶的多列(分批買進)合併成一筆:股數、成本、擔保股數加總,購買日取最早 */
function consolidateStocks(rows: ParsedStock[]): ParsedStock[] {
  const merged = new Map<string, ParsedStock>();
  for (const row of rows) {
    const key = `${row.symbol}|${platformOf(row)}`;
    const prev = merged.get(key);
    if (!prev) { merged.set(key, row); continue; }
    const dates = [prev.purchaseDate, row.purchaseDate].filter(d => d !== undefined).sort();
    merged.set(key, {
      ...prev,
      shares: prev.shares + row.shares,
      avgCost: prev.avgCost + row.avgCost,
      collateralShares: prev.collateralShares === undefined && row.collateralShares === undefined
        ? undefined : (prev.collateralShares ?? 0) + (row.collateralShares ?? 0),
      purchaseDate: dates[0],
    });
  }
  return [...merged.values()];
}

/** 要更新的既有持股:同證券戶優先;既有的沒填證券戶,或檔案沒填且只有一筆同代號持股時,視為同一筆 */
function findExistingHolding(prev: StockItem[], row: ParsedStock): StockItem | undefined {
  // 舊版匯入可能存了沒有 .TW 的代號
  const same = prev.filter(s => normalizeImportedSymbol(s.symbol) === row.symbol);
  return same.find(s => platformOf(s) === platformOf(row))
    ?? (row.platform ? same.find(s => !s.platform?.trim()) : same.length === 1 ? same[0] : undefined);
}

/** 匯入股票:同代號、同證券戶已存在時更新股數與成本(保留其他欄位),否則新增 */
export function mergeImportedStocks(prev: StockItem[], rows: ParsedStock[], genId: () => string): StockItem[] {
  const updates = new Map<string, ParsedStock>();
  const added: StockItem[] = [];
  for (const row of consolidateStocks(rows)) {
    const existing = findExistingHolding(prev.filter(s => !updates.has(s.id)), row);
    if (existing) updates.set(existing.id, row);
    else added.push({ ...row, id: genId() });
  }
  return [
    ...prev.map(s => {
      const row = updates.get(s.id);
      if (!row) return s;
      const next = { ...s, symbol: row.symbol, shares: row.shares, avgCost: row.avgCost };
      return s.platform?.trim() || !row.platform ? next : { ...next, platform: row.platform };
    }),
    ...added,
  ];
}

/** 匯入資產項目:加到對應類別的最後面並記錄匯入時間;沒有新項目的類別維持原物件 */
export function appendImportedAssets(
  assets: AssetCategory[], rows: ParsedAsset[], genId: () => string, ts: string = new Date().toISOString(),
): AssetCategory[] {
  return assets.map(cat => {
    const toAdd = rows.filter(r => r.categoryId === cat.id);
    if (toAdd.length === 0) return cat;
    return { ...cat, items: [...cat.items, ...toAdd.map(r => ({ id: genId(), ...r.item, updatedAt: ts }))] };
  });
}
