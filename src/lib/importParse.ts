/**
 * CSV / Excel 匯入的解析邏輯(純函式,與 UI 無關,便於測試)。
 * 輸入為 xlsx sheet_to_json({ header: 1 }) 的二維字串陣列,第一列為表頭。
 */
import type { StockItem, StockSector, CashFlowItem, CashflowTemplate, MonthRecord, AssetCategory, AssetItem, AnnualEntry, AnnualEntryCategory } from '../types';
import { resolveMonthRecord } from './cashflowCalc';
import { platformOf } from './stockPortfolio';
import { isValidSymbol } from './symbolValidation';

export type ImportType = 'stocks' | 'assets' | 'income' | 'expense';

export type ParsedStock = Omit<StockItem, 'id'>;

export type ParsedAsset = {
  categoryId: string;
  categoryTitle: string;
  item: Omit<AssetItem, 'id'>;
};

/** date 有值 = 某一天的單筆收支;沒有 = 每月固定項目 */
export type ParsedCashflow = Omit<CashFlowItem, 'id'> & { date?: string };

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

/** 依標題文字找出每個欄位在第幾欄(忽略括號說明、空白與大小寫) */
function findColumns<F extends string>(header: unknown[], names: Record<F, string[]>): Partial<Record<F, number>> {
  const titles = header.map(h => String(h ?? '').replace(/[（(].*?[）)]/g, '').replace(/\s/g, '').toLowerCase());
  const columns: Partial<Record<F, number>> = {};
  for (const field of Object.keys(names) as F[]) {
    // 名單前面的寫法優先,例如同時有「支出」和「金額」時取「支出」
    for (const name of names[field]) {
      const i = titles.indexOf(name);
      if (i >= 0) { columns[field] = i; break; }
    }
  }
  return columns;
}

function stockColumns(header: unknown[]): Partial<Record<StockField, number>> {
  const columns = findColumns(header, STOCK_HEADERS);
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

const NAME_HEADERS = ['名稱', '項目', '項目名稱', '品項', '摘要', '說明', '內容', '明細', '商家', '店家', 'name', 'description'];
const CATEGORY_HEADERS = ['類別', '分類', '種類', '科目', 'category'];

const ASSET_HEADERS: Record<'category' | 'name' | 'amount', string[]> = {
  category: CATEGORY_HEADERS,
  name: [...NAME_HEADERS, '帳戶', '帳戶名稱'],
  amount: ['金額', '餘額', '市值', '現值', '價值', 'amount'],
};

export function parseAssets(rows: unknown[][], categories: AssetCategory[]): ParseResult<ParsedAsset> {
  const found = findColumns(rows[0] ?? [], ASSET_HEADERS);
  // 標題列認不出來時,依範本的欄位順序讀取
  const col = { category: 0, name: 1, amount: 2 };
  if (found.category !== undefined && found.name !== undefined && found.amount !== undefined) Object.assign(col, found);
  const parsed: ParsedRow<ParsedAsset>[] = dataRows(rows, 3).map(row => {
    const categoryTitle = row[col.category] ?? '', name = row[col.name] ?? '', amountRaw = row[col.amount] ?? '';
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

const TYPE_LABEL = { income: '收入', expense: '支出' } as const;

type CashflowField = 'type' | 'name' | 'amount' | 'category' | 'recurring' | 'date';

const CASHFLOW_AMOUNT: Record<'income' | 'expense', string[]> = {
  income: ['收入', '收入金額', '存入', '存入金額'],
  expense: ['支出', '支出金額', '花費', '消費金額', '提出', '提出金額'],
};

/** 儲存格的類型(英文或中文);看不出來為 null */
function cashflowTypeOf(raw: string): 'income' | 'expense' | null {
  const t = raw.toLowerCase();
  if (t === 'income' || t === '收入') return 'income';
  if (t === 'expense' || t === '支出') return 'expense';
  return null;
}

/** 找出收支檔的欄位位置;舊範本沒有可辨識的標題時依固定順序,其他情況直接說明缺哪一欄 */
function cashflowColumns(rows: unknown[][], type: 'income' | 'expense'): Partial<Record<CashflowField, number>> {
  const columns = findColumns<CashflowField>(rows[0] ?? [], {
    type: ['類型', '收支', '收支別', '收/支', 'type'],
    name: NAME_HEADERS,
    amount: [...CASHFLOW_AMOUNT[type], '金額', '價格', 'amount'],
    category: CATEGORY_HEADERS,
    recurring: ['週期性'],
    date: ['日期', '交易日期', '消費日期', '記帳日期', '時間', 'date'],
  });
  if (columns.name !== undefined && columns.amount !== undefined) return columns;
  if (rows.slice(1).some(r => cashflowTypeOf(String(r[0] ?? '').trim()))) {
    return { type: 0, name: 1, amount: 2, category: 3, recurring: 4 };
  }
  const lost = [columns.name === undefined && '「名稱」', columns.amount === undefined && '「金額」'].filter(Boolean).join('和');
  throw new Error(`找不到${lost}欄。請在檔案第一列寫上欄位名稱，或下載範本來填。`);
}

/**
 * 收支匯入:依第一列的欄位名稱對應,不限順序。
 * 有日期的列是當月的單筆收支,沒有日期的是每月固定項目(見 splitImportedCashflow)。
 */
export function parseCashflow(rows: unknown[][], type: 'income' | 'expense'): ParseResult<ParsedCashflow> {
  const col = cashflowColumns(rows, type);
  const other = type === 'income' ? 'expense' : 'income';
  // 收入、支出分成兩欄的檔案:另一種的列在這一欄是空的,略過即可,不算錯誤
  const otherAmount = findColumns(rows[0] ?? [], { amount: CASHFLOW_AMOUNT[other] }).amount;
  const parsed = dataRows(rows, 5).flatMap((row): ParsedRow<ParsedCashflow>[] => {
    const cell = (field: CashflowField) => {
      const i = col[field];
      return i === undefined ? '' : row[i] ?? '';
    };
    const name = cell('name'), amountRaw = cell('amount'), dateRaw = cell('date');
    if (!amountRaw && otherAmount !== undefined && row[otherAmount]) return [];
    const raw = { name, amount: amountRaw, category: cell('category'), when: dateRaw };
    const invalid = (reason: string): ParsedRow<ParsedCashflow>[] => [{ valid: false, data: raw, reason }];
    if (col.type !== undefined) {
      const rowType = cashflowTypeOf(cell('type'));
      if (rowType === other) return invalid(`這一列是${TYPE_LABEL[other]}，不是${TYPE_LABEL[type]}`);
      if (!rowType) return invalid('看不出是收入還是支出');
    }
    if (!name) return invalid('名稱為必填');
    const amount = toNumber(amountRaw);
    if (isNaN(amount) || amount < 0) return invalid('金額格式錯誤');
    const date = dateRaw ? toIsoDate(dateRaw) : undefined;
    if (dateRaw && !date) return invalid('日期格式錯誤');
    return [{
      valid: true,
      data: {
        name, amount, category: raw.category,
        isRecurring: !date && cell('recurring').toLowerCase() !== 'false',
        ...(date ? { date } : {}),
      },
    }];
  });
  return summarize(parsed);
}

export const CSV_TEMPLATES: Record<ImportType, string> = {
  stocks:  '代號,名稱,股數,平均成本（每股）,平台,質押股數,產業,備注,購買日期\n2330.TW,台積電,2000,600,元大,500,科技,,2023-01-15\nAAPL,Apple,100,150,,,科技,,\n',
  assets:  '類別,名稱,金額\n流動資金,銀行活存,300000\n投資,台股基金,100000\n固定資產,自用住宅,1200000\n',
  income:  '類型,名稱,金額,類別,日期（每月固定的留空）\n收入,薪資收入,80000,薪資,\n收入,年終獎金,50000,獎金,2026-01-15\n',
  expense: '類型,名稱,金額,類別,日期（每月固定的留空）\n支出,房租,20000,居住,\n支出,聚餐,1500,餐飲,2026-01-15\n',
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

/** 單筆收支的類別:名稱對得上就用,否則歸到「其他收入 / 其他支出」 */
function entryCategoryOf(category: string, type: 'income' | 'expense'): AnnualEntryCategory {
  if (type === 'income') return /獎金/.test(category) ? 'bonus' : /股利|股息/.test(category) ? 'dividend' : 'other_income';
  return /旅/.test(category) ? 'travel' : /醫|健康/.test(category) ? 'medical' : /設備|3C/i.test(category) ? 'equipment' : 'one_time_expense';
}

/** 匯入的收支分成「每月固定項目」與「某個月的單筆」 */
export function splitImportedCashflow(rows: ParsedCashflow[], type: 'income' | 'expense'): {
  fixed: Omit<CashFlowItem, 'id'>[];
  oneTime: Omit<AnnualEntry, 'id'>[];
} {
  const fixed: Omit<CashFlowItem, 'id'>[] = [];
  const oneTime: Omit<AnnualEntry, 'id'>[] = [];
  for (const { date, ...item } of rows) {
    if (!date) { fixed.push(item); continue; }
    oneTime.push({
      year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)),
      name: item.name, amount: item.amount, category: entryCategoryOf(item.category, type),
    });
  }
  return { fixed, oneTime };
}

/** 匯入的每月固定項目加進指定月份;該月還沒有紀錄時,以沿用的項目為基礎建立,匯入後馬上看得到 */
export function addFixedToMonth(
  records: Record<string, MonthRecord>,
  monthKey: string,
  template: CashflowTemplate,
  type: 'income' | 'expense',
  items: Omit<CashFlowItem, 'id'>[],
  genId: () => string,
): Record<string, MonthRecord> {
  const rec = resolveMonthRecord(records, monthKey, template);
  return { ...records, [monthKey]: { ...rec, [type]: [...rec[type], ...items.map(i => ({ ...i, id: genId() }))] } };
}
