import { describe, it, expect } from 'vitest';
import { maxCollateralUnits, normalizeCollateralShares, stockLogoUrl } from './stockUtils';

describe('擔保品整張規則', () => {
  it('台股最多可質押的張數 = 持股無條件捨去到整張', () => {
    expect(maxCollateralUnits(2500, '台股')).toBe(2);
    expect(maxCollateralUnits(999, '台股')).toBe(0);
    expect(maxCollateralUnits(30, '美股')).toBe(30);
  });

  it('台股擔保股數捨去到 1,000 股的倍數且不超過持股', () => {
    expect(normalizeCollateralShares(500, 1000, '台股')).toBe(0);
    expect(normalizeCollateralShares(1500, 2000, '台股')).toBe(1000);
    expect(normalizeCollateralShares(3000, 2500, '台股')).toBe(2000);
    expect(normalizeCollateralShares(-1000, 2000, '台股')).toBe(0);
  });

  it('美股以股計，只限制不超過持股', () => {
    expect(normalizeCollateralShares(15, 10, '美股')).toBe(10);
    expect(normalizeCollateralShares(7, 10, '美股')).toBe(7);
  });
});

describe('stockLogoUrl', () => {
  it('台股沒有圖示可抓,不發請求、也不把代號送給第三方', () => {
    expect(stockLogoUrl('2330.TW')).toBeNull();
    expect(stockLogoUrl('6488.TWO')).toBeNull();
  });

  it('美股回傳圖示網址', () => {
    expect(stockLogoUrl('AAPL')).toBe('https://assets.parqet.com/logos/symbol/AAPL?variant=light');
  });
});
