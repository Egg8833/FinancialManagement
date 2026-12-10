/**
 * CSV / Excel 匯入的解析邏輯(純函式,與 UI 無關,便於測試)。
 * 輸入為 xlsx sheet_to_json({ header: 1 }) 的二維字串陣列,第一列為表頭。
 */
import type { StockItem, StockSector, CashFlowItem, AssetCategory, AssetItem } from '../types';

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

export function parseStocks(rows: unknown[][]): ParseResult<ParsedStock> {
  const parsed: ParsedRow<ParsedStock>[] = dataRows(rows, 9).map(row => {
    const [symbol, , sharesRaw, avgCostRaw, platform, collateralRaw, sectorRaw, notes, purchaseDate] = row;
    const raw = { symbol, shares: sharesRaw, avgCost: avgCostRaw };
    if (!symbol) return { valid: false, data: raw, reason: '代號為必填' };
    const shares = Number(sharesRaw);
    if (!sharesRaw || isNaN(shares) || shares < 0)
      return { valid: false, data: raw, reason: '股數格式錯誤' };
    const avgCost = avgCostRaw ? Number(avgCostRaw) : 0;
    if (isNaN(avgCost)) return { valid: false, data: raw, reason: '平均成本格式錯誤' };
    const collateralShares = collateralRaw ? Number(collateralRaw) : undefined;
    const sector = VALID_SECTORS.includes(sectorRaw as StockSector)
      ? (sectorRaw as StockSector) : undefined;
    return {
      valid: true,
      data: {
        symbol, shares, avgCost,
        platform: platform || undefined,
        // 擔保股數不可超過持股數
        collateralShares: collateralShares !== undefined && !isNaN(collateralShares) && collateralShares >= 0 ? Math.min(collateralShares, shares) : undefined,
        sector,
        notes: notes || undefined,
        purchaseDate: purchaseDate || undefined,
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
    const amount = Number(amountRaw);
    if (!amountRaw || isNaN(amount) || amount < 0)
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
    const amount = Number(amountRaw);
    if (!amountRaw || isNaN(amount) || amount < 0)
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
  stocks:  '代號,名稱,股數,平均成本,平台,質押股數,產業,備注,購買日期\n2330.TW,台積電,2000,600,元大,500,科技,,2023-01-15\nAAPL,Apple,100,150,,,科技,,\n',
  assets:  '類別,名稱,金額\n流動資金,銀行活存,300000\n投資,台股基金,100000\n固定資產,自用住宅,1200000\n',
  income:  '類型,名稱,金額,類別,週期性,月預算\nincome,薪資收入,80000,Salary,true,\nincome,兼職收入,20000,Freelance,true,\n',
  expense: '類型,名稱,金額,類別,週期性,月預算\nexpense,房租,20000,Housing,true,25000\nexpense,伙食費,15000,Food,true,\n',
};

// ─── 套用匯入結果 ──────────────────────────────────────────────────────────────

/** 取出解析結果中的有效資料 */
export function validRowsOf<T>(result: ParseResult<T>): T[] {
  return result.rows.filter((r): r is ValidRow<T> => r.valid).map(r => r.data);
}

/** 匯入股票:代號已存在時更新股數與成本(保留其他欄位),否則新增 */
export function mergeImportedStocks(prev: StockItem[], rows: ParsedStock[], genId: () => string): StockItem[] {
  const updated = [...prev];
  for (const row of rows) {
    const idx = updated.findIndex(s => s.symbol === row.symbol);
    if (idx >= 0) updated[idx] = { ...updated[idx], shares: row.shares, avgCost: row.avgCost };
    else updated.push({ ...row, id: genId() });
  }
  return updated;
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
