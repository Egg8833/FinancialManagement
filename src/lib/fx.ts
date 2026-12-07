import type { AssetCategory, AssetItem, AssetCurrency } from '../types';

/** 資產項目可選的外幣(台幣以外) */
export const FOREIGN_CURRENCIES = ['USD', 'JPY', 'EUR', 'CNY', 'HKD', 'GBP', 'AUD'] as const satisfies readonly AssetCurrency[];

export const CURRENCY_LABELS: Record<AssetCurrency, string> = {
  TWD: '台幣', USD: '美元', JPY: '日圓', EUR: '歐元', CNY: '人民幣', HKD: '港幣', GBP: '英鎊', AUD: '澳幣',
};

/** 各外幣對台幣匯率(1 外幣 = ? 台幣) */
export type FxRates = Partial<Record<AssetCurrency, number>>;

/** Yahoo Finance 的匯率代號,例如 USDTWD=X */
export const fxSymbol = (c: AssetCurrency) => `${c}TWD=X`;

export function isAssetCurrency(v: unknown): v is AssetCurrency {
  return typeof v === 'string' && (v === 'TWD' || (FOREIGN_CURRENCIES as readonly string[]).includes(v));
}

/** 取匯率:美元以使用者設定(usdToTwd)為準,與股票計算一致;查不到時回 null */
export function rateFor(currency: AssetCurrency, rates: FxRates, usdToTwd: number): number | null {
  if (currency === 'TWD') return 1;
  if (currency === 'USD') return usdToTwd > 0 ? usdToTwd : null;
  const r = rates[currency];
  return typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : null;
}

/** 外幣項目換算台幣;沒有匯率時沿用原本存的台幣金額 */
export function itemAmountTWD(item: AssetItem, rates: FxRates, usdToTwd: number): number {
  if (!item.currency || item.currency === 'TWD' || typeof item.foreignAmount !== 'number') return item.amount;
  const rate = rateFor(item.currency, rates, usdToTwd);
  return rate === null ? item.amount : Math.round(item.foreignAmount * rate);
}

/** 依最新匯率重算所有外幣項目的台幣金額;沒有變動的類別保留原參考 */
export function applyFxToAssets(categories: AssetCategory[], rates: FxRates, usdToTwd: number): AssetCategory[] {
  let changed = false;
  const next = categories.map(cat => {
    let catChanged = false;
    const items = cat.items.map(item => {
      const amount = itemAmountTWD(item, rates, usdToTwd);
      if (amount === item.amount) return item;
      catChanged = true;
      return { ...item, amount };
    });
    if (!catChanged) return cat;
    changed = true;
    return { ...cat, items };
  });
  return changed ? next : categories;
}

/** 由報價 API 回應解析出匯率;只收有效的正數 */
export function parseFxQuotes(data: Record<string, { price?: unknown } | undefined>): FxRates {
  const out: FxRates = {};
  for (const c of FOREIGN_CURRENCIES) {
    const price = data[fxSymbol(c)]?.price;
    if (typeof price === 'number' && Number.isFinite(price) && price > 0) out[c] = price;
  }
  return out;
}
