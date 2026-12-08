import { describe, it, expect } from 'vitest';
import { buildAssetDraft } from './assetDraft';

const base = { name: '存款', fxRates: { JPY: 0.21 }, usdToTwd: 32 };

describe('buildAssetDraft', () => {
  it('台幣:金額原樣,不記幣別與外幣金額', () => {
    expect(buildAssetDraft({ ...base, currency: 'TWD', input: 1000 })).toEqual({
      name: '存款', amount: 1000, currency: undefined, foreignAmount: undefined, apy: undefined,
    });
  });

  it('美元:以 usdToTwd 換算並四捨五入', () => {
    expect(buildAssetDraft({ ...base, currency: 'USD', input: 10.3 })).toMatchObject({
      amount: 330, currency: 'USD', foreignAmount: 10.3,
    });
  });

  it('其他外幣:以 fxRates 換算', () => {
    expect(buildAssetDraft({ ...base, currency: 'JPY', input: 10000 })).toMatchObject({
      amount: 2100, currency: 'JPY', foreignAmount: 10000,
    });
  });

  it('外幣沒有匯率時回傳 null', () => {
    expect(buildAssetDraft({ ...base, currency: 'EUR', input: 100 })).toBeNull();
    expect(buildAssetDraft({ ...base, usdToTwd: 0, currency: 'USD', input: 100 })).toBeNull();
  });

  it('年利率:大於 0 才記,上限 100,空白或無效不記', () => {
    const apyOf = (apyText: string) => buildAssetDraft({ ...base, currency: 'TWD', input: 1, apyText })?.apy;
    expect(apyOf('1.5')).toBe(1.5);
    expect(apyOf('250')).toBe(100);
    expect(apyOf('')).toBeUndefined();
    expect(apyOf('0')).toBeUndefined();
    expect(apyOf('-2')).toBeUndefined();
    expect(apyOf('abc')).toBeUndefined();
  });
});
