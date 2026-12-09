import { describe, it, expect } from 'vitest';
import { applyFxToAssets, itemAmountTWD, parseFxQuotes, rateFor, usdRateOf, withLegacyUsd, DEFAULT_USD_TWD } from './fx';
import type { AssetCategory } from '../types';

const cat = (items: AssetCategory['items']): AssetCategory => ({
  id: 'c1', title: '現金', description: '', colorClass: '', bgClass: '', updatedAt: '', items,
});

describe('fx', () => {
  it('各幣別(含美元)都用匯率表,台幣為 1', () => {
    expect(rateFor('TWD', {})).toBe(1);
    expect(rateFor('USD', { USD: 30 })).toBe(30);
    expect(rateFor('JPY', { JPY: 0.21 })).toBe(0.21);
    expect(rateFor('EUR', {})).toBeNull();
  });

  it('usdRateOf:取匯率表的美元,沒有或無效時用預設值', () => {
    expect(usdRateOf({ USD: 31.2 })).toBe(31.2);
    expect(usdRateOf({})).toBe(DEFAULT_USD_TWD);
    expect(usdRateOf({ USD: 0 })).toBe(DEFAULT_USD_TWD);
  });

  it('外幣項目依匯率換算;沒有匯率時沿用原金額', () => {
    expect(itemAmountTWD({ id: '1', name: 'a', amount: 0, currency: 'USD', foreignAmount: 1000 }, { USD: 31.5 })).toBe(31500);
    expect(itemAmountTWD({ id: '1', name: 'a', amount: 5000, currency: 'EUR', foreignAmount: 100 }, {})).toBe(5000);
    expect(itemAmountTWD({ id: '1', name: 'a', amount: 7 }, {})).toBe(7);
  });

  it('applyFxToAssets 沒有變動時回傳同一參考', () => {
    const cats = [cat([{ id: '1', name: 'a', amount: 100 }])];
    expect(applyFxToAssets(cats, {})).toBe(cats);
    const fx = [cat([{ id: '1', name: 'a', amount: 0, currency: 'JPY', foreignAmount: 10000 }])];
    const out = applyFxToAssets(fx, { JPY: 0.2 });
    expect(out).not.toBe(fx);
    expect(out[0].items[0].amount).toBe(2000);
  });

  it('parseFxQuotes 只收有效正數', () => {
    expect(parseFxQuotes({ 'JPYTWD=X': { price: 0.21 }, 'EURTWD=X': { price: -1 }, 'HKDTWD=X': { price: 'x' } }))
      .toEqual({ JPY: 0.21 });
  });

  it('withLegacyUsd:沒有美元匯率時補上舊版 usdToTwd,已有或舊值無效時回原參考', () => {
    const empty = { JPY: 0.2 };
    expect(withLegacyUsd(empty, 31)).toEqual({ JPY: 0.2, USD: 31 });
    const hasUsd = { USD: 30 };
    expect(withLegacyUsd(hasUsd, 31)).toBe(hasUsd);
    for (const bad of [undefined, null, 0, -5, NaN, '31']) {
      expect(withLegacyUsd(empty, bad)).toBe(empty);
    }
  });
});
