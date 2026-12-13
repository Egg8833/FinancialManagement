/**
 * 範例資料的辨識與移除。
 * 使用者常從範例開始、改幾筆再加自己的:不能用「還有某一筆範例」就把整份資料當成範例,
 * 「清除範例」也只能移除範例項目,自己新增的一律保留。
 */
import type { AssetCategory, LiabilityItem, MonthRecord } from '../types';
import { ASSET_CATEGORY_TEMPLATES, DEMO_PERSONAS, isDemoId, type DemoDataset } from './demoData';

// 資產、負債的範例項目用短 id(l1、li2…);其他資料一律用 demo- 前綴。id 與日期無關,建一次即可
const DEMO_ASSET_IDS = new Set(DEMO_PERSONAS.flatMap(p => {
  const d = p.build(new Date());
  return [...d.assets.flatMap(c => c.items.map(i => i.id)), ...d.liabilities.map(l => l.id)];
}));
const TEMPLATE_IDS = new Set(ASSET_CATEGORY_TEMPLATES.map(t => t.id));

export function isDemoItemId(id: string): boolean {
  return isDemoId(id) || DEMO_ASSET_IDS.has(id);
}

/** 股票市值等自動項目只在畫面上合併顯示,不是使用者的資料 */
const isAutoItem = (id: string) => id.startsWith('auto-');

function allItemIds(d: DemoDataset): string[] {
  return [
    ...d.assets.flatMap(c => c.items.map(i => i.id)).filter(id => !isAutoItem(id)),
    ...d.liabilities.map(x => x.id),
    ...d.stocks.map(x => x.id),
    ...d.loans.map(x => x.id),
    ...d.pledges.map(x => x.id),
    ...d.cashflow.income.map(x => x.id),
    ...d.cashflow.expense.map(x => x.id),
    ...d.goals.map(x => x.id),
    ...d.policies.map(x => x.id),
    ...d.creditCards.map(x => x.id),
  ];
}

/** 範例項目與使用者自己的項目各有幾筆 */
export function countDemoAndOwn(d: DemoDataset): { demo: number; own: number } {
  const ids = allItemIds(d);
  const demo = ids.filter(isDemoItemId).length;
  return { demo, own: ids.length - demo };
}

/**
 * 移除所有範例項目,自己新增的保留。
 * keepCategories:四個常用類別即使變空也留著(沒有就補上);否則只留還有項目的類別。
 * 使用者自建的類別(非常用類別)一律保留。
 */
export function stripDemoItems(d: DemoDataset, { keepCategories }: { keepCategories: boolean }): DemoDataset {
  const own = <T extends { id: string }>(list: T[]) => list.filter(x => !isDemoItemId(x.id));
  let assets = d.assets
    .map(c => ({ ...c, items: own(c.items) }))
    .filter(c => c.items.length > 0 || keepCategories || !TEMPLATE_IDS.has(c.id));
  if (keepCategories) {
    const now = new Date().toISOString();
    const missing = ASSET_CATEGORY_TEMPLATES.filter(t => !assets.some(c => c.id === t.id));
    assets = [...assets, ...missing.map(t => ({ ...t, items: [], updatedAt: now }))];
  }
  return {
    assets,
    liabilities: own(d.liabilities),
    stocks: own(d.stocks),
    loans: own(d.loans),
    pledges: own(d.pledges),
    cashflow: { income: own(d.cashflow.income), expense: own(d.cashflow.expense) },
    goals: own(d.goals),
    policies: own(d.policies),
    creditCards: own(d.creditCards),
  };
}

/** 有沒有自己的資產或負債(不含範例項目、股票自動項目) */
export function hasOwnAssetData(assets: AssetCategory[], liabilities: LiabilityItem[]): boolean {
  return assets.some(c => c.items.some(i => !isAutoItem(i.id) && !isDemoItemId(i.id)))
    || liabilities.some(l => !isDemoItemId(l.id));
}

/**
 * 每月收支紀錄是當月項目的完整副本,範例項目也會被複製進去,一併移除。
 * 只剩範例項目的月份整個拿掉:留下空紀錄會蓋過固定收支,當月變成 0。
 */
export function stripDemoMonthlyRecords(records: Record<string, MonthRecord>): Record<string, MonthRecord> {
  const out: Record<string, MonthRecord> = {};
  for (const [key, rec] of Object.entries(records)) {
    const income = rec.income.filter(i => !isDemoItemId(i.id));
    const expense = rec.expense.filter(i => !isDemoItemId(i.id));
    if (income.length + expense.length > 0) out[key] = { income, expense };
  }
  return out;
}
