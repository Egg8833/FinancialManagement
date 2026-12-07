import { describe, it, expect } from 'vitest';
import type { StockItem } from '../types';
import { buildPortfolioSeries, type DailyBar } from './portfolioSeries';

const stock = (symbol: string, shares: number, purchaseDate?: string): StockItem =>
  ({ id: symbol, symbol, shares, avgCost: 1, purchaseDate });

const bars = new Map<string, DailyBar[]>([
  ['2330.TW', [
    { date: '2026-01-02', close: 100 },
    { date: '2026-01-05', close: 110 },
    { date: '2026-01-06', close: 120 },
  ]],
  // 美股日期與台股不完全重疊
  ['AAPL', [
    { date: '2026-01-02', close: 10 },
    { date: '2026-01-06', close: 12 },
  ]],
]);

describe('buildPortfolioSeries', () => {
  it('合併各代號日期,美股換成台幣', () => {
    const s = buildPortfolioSeries([stock('2330.TW', 1000), stock('AAPL', 10)], bars, 30);
    expect(s).toEqual([
      { date: '2026-01-02', value: 100_000 + 10 * 10 * 30 },
      // AAPL 1/5 沒有收盤價:沿用前一天 10
      { date: '2026-01-05', value: 110_000 + 10 * 10 * 30 },
      { date: '2026-01-06', value: 120_000 + 12 * 10 * 30 },
    ]);
  });

  it('respectPurchaseDate:購買日之前不計入;關閉時整段套用目前持股', () => {
    const items = [stock('2330.TW', 1000), stock('AAPL', 10, '2026-01-05')];
    const real = buildPortfolioSeries(items, bars, 30);
    expect(real[0].value).toBe(100_000);
    expect(real[1].value).toBe(110_000 + 3_000);

    const current = buildPortfolioSeries(items, bars, 30, { respectPurchaseDate: false });
    expect(current[0].value).toBe(100_000 + 3_000);
  });

  it('某代號在最早日期前沒有任何價格時略過該代號', () => {
    const late = new Map(bars);
    late.set('AAPL', [{ date: '2026-01-06', close: 12 }]);
    const s = buildPortfolioSeries([stock('2330.TW', 1000), stock('AAPL', 10)], late, 30);
    expect(s[0].value).toBe(100_000);
    expect(s[2].value).toBe(120_000 + 3_600);
  });

  it('沒有資料時回傳空陣列,金額四捨五入', () => {
    expect(buildPortfolioSeries([stock('2330.TW', 1)], new Map(), 30)).toEqual([]);
    const odd = new Map([['AAPL', [{ date: '2026-01-02', close: 1.234 }]]]);
    expect(buildPortfolioSeries([stock('AAPL', 1)], odd, 31.5)).toEqual([{ date: '2026-01-02', value: 39 }]);
  });
});
