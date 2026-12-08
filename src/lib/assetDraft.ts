import type { AssetItem, AssetCurrency } from '../types';
import { rateFor, type FxRates } from './fx';

/** 新增/編輯資產項目的內容;外幣項目 amount 為換算後台幣 */
export type AssetDraft = Pick<AssetItem, 'name' | 'amount' | 'currency' | 'foreignAmount' | 'apy'>;

/**
 * 依幣別把輸入金額轉成 AssetDraft。
 * - 台幣:amount 即輸入值,不記幣別與外幣金額
 * - 外幣:amount 為依匯率換算後四捨五入的台幣,foreignAmount 保留原始外幣金額;沒有匯率時回傳 null
 * - 年利率:只接受大於 0 的數字,上限 100%;空白或無效時不記
 */
export function buildAssetDraft(o: {
  name: string;
  currency: AssetCurrency;
  input: number;
  apyText?: string;
  fxRates: FxRates;
  usdToTwd: number;
}): AssetDraft | null {
  const apyNum = Number(o.apyText ?? '');
  const apy = Number.isFinite(apyNum) && apyNum > 0 ? Math.min(apyNum, 100) : undefined;
  if (o.currency === 'TWD') return { name: o.name, amount: o.input, currency: undefined, foreignAmount: undefined, apy };
  const rate = rateFor(o.currency, o.fxRates, o.usdToTwd);
  if (rate === null) return null;
  return { name: o.name, amount: Math.round(o.input * rate), currency: o.currency, foreignAmount: o.input, apy };
}
