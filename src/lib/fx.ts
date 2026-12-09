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

/** 還沒取得美元匯率時的預設值 */
export const DEFAULT_USD_TWD = 32;

/** 取匯率(1 外幣 = ? 台幣);查不到時回 null */
export function rateFor(currency: AssetCurrency, rates: FxRates): number | null {
  if (currency === 'TWD') return 1;
  const r = rates[currency];
  return typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : null;
}

/**
 * 美元匯率:股票、股利、質押與外幣資產共用(全站唯一來源是匯率表的 USD)。
 * 還沒取得匯率時用預設值,讓美股市值等計算仍有合理數字。
 */
export function usdRateOf(rates: FxRates): number {
  return rateFor('USD', rates) ?? DEFAULT_USD_TWD;
}

/** 舊版獨立存放的美元匯率設定鍵(雲端 app_state 鍵名 / 訪客 localStorage 鍵名),只用於搬移舊資料 */
export const LEGACY_USD_KEY = 'usdToTwd';
export const LEGACY_USD_STORAGE_KEY = 'app-usd-twd-v1';

/**
 * 舊資料搬移:匯率表還沒有美元匯率、但有舊版 usdToTwd 設定時,把舊值補進 fxRates.USD。
 * 已有美元匯率或舊值無效時回傳原參考(呼叫端可用 === 判斷是否需要寫入)。
 */
export function withLegacyUsd(rates: FxRates, legacy: unknown): FxRates {
  if (rateFor('USD', rates) !== null) return rates;
  if (typeof legacy !== 'number' || !Number.isFinite(legacy) || legacy <= 0) return rates;
  return { ...rates, USD: legacy };
}

/** 外幣項目換算台幣;沒有匯率時沿用原本存的台幣金額 */
export function itemAmountTWD(item: AssetItem, rates: FxRates): number {
  if (!item.currency || item.currency === 'TWD' || typeof item.foreignAmount !== 'number') return item.amount;
  const rate = rateFor(item.currency, rates);
  return rate === null ? item.amount : Math.round(item.foreignAmount * rate);
}

/** 依最新匯率重算所有外幣項目的台幣金額;沒有變動的類別保留原參考 */
export function applyFxToAssets(categories: AssetCategory[], rates: FxRates): AssetCategory[] {
  let changed = false;
  const next = categories.map(cat => {
    let catChanged = false;
    const items = cat.items.map(item => {
      const amount = itemAmountTWD(item, rates);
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
