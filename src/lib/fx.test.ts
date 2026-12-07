import { describe, it, expect } from 'vitest';
import { applyFxToAssets, itemAmountTWD, parseFxQuotes, rateFor, isAssetCurrency } from './fx';
import type { AssetCategory } from '../types';

const cat = (items: AssetCategory['items']): AssetCategory => ({
  id: 'c1', title: '現金', description: '', colorClass: '', bgClass: '', updatedAt: '', items,
});

describe('fx', () => {
  it('美元用 usdToTwd,其他幣別用匯率表,台幣為 1', () => {
    expect(rateFor('TWD', {}, 32)).toBe(1);
    expect(rateFor('USD', { USD: 30 }, 32)).toBe(32);
    expect(rateFor('JPY', { JPY: 0.21 }, 32)).toBe(0.21);
    expect(rateFor('EUR', {}, 32)).toBeNull();
  });

  it('外幣項目依匯率換算;沒有匯率時沿用原金額', () => {
    expect(itemAmountTWD({ id: '1', name: 'a', amount: 0, currency: 'USD', foreignAmount: 1000 }, {}, 31.5)).toBe(31500);
    expect(itemAmountTWD({ id: '1', name: 'a', amount: 5000, currency: 'EUR', foreignAmount: 100 }, {}, 32)).toBe(5000);
    expect(itemAmountTWD({ id: '1', name: 'a', amount: 7 }, {}, 32)).toBe(7);
  });

  it('applyFxToAssets 沒有變動時回傳同一參考', () => {
    const cats = [cat([{ id: '1', name: 'a', amount: 100 }])];
    expect(applyFxToAssets(cats, {}, 32)).toBe(cats);
    const fx = [cat([{ id: '1', name: 'a', amount: 0, currency: 'JPY', foreignAmount: 10000 }])];
    const out = applyFxToAssets(fx, { JPY: 0.2 }, 32);
    expect(out).not.toBe(fx);
    expect(out[0].items[0].amount).toBe(2000);
  });

  it('parseFxQuotes 只收有效正數', () => {
    expect(parseFxQuotes({ 'JPYTWD=X': { price: 0.21 }, 'EURTWD=X': { price: -1 }, 'HKDTWD=X': { price: 'x' } }))
      .toEqual({ JPY: 0.21 });
  });

  it('isAssetCurrency', () => {
    expect(isAssetCurrency('JPY')).toBe(true);
    expect(isAssetCurrency('XYZ')).toBe(false);
  });
});
