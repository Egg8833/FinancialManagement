import { describe, it, expect } from 'vitest';
import type { DividendRecord, StockItem } from '../types';
import { performanceMetrics, mergeBySymbol, nhiPremium, nhiSummary, holdingDaysSince } from './performanceCalc';

const NOW = Date.parse('2026-12-02T00:00:00Z');

describe('performanceMetrics', () => {
  const item: StockItem = { id: 'a', symbol: 'AAPL', shares: 10, avgCost: 1000, purchaseDate: '2025-12-02' };

  it('美股以報價幣別換匯,含息報酬與年化', () => {
    const m = performanceMetrics(item, { price: 120, changePercent: 0, currency: 'USD' }, 30, 600, NOW);
    expect(m.costTWD).toBe(30000);
    expect(m.valueTWD).toBe(36000);
    expect(m.unrealizedPct).toBeCloseTo(0.2);
    expect(m.totalReturnPct).toBeCloseTo(0.22);
    expect(m.annualized).toBeCloseTo(0.22, 2);
    expect(m.holdingDays).toBe(365);
  });

  it('無報價:市值 0,報酬率為 null', () => {
    const m = performanceMetrics(item, undefined, 30, 0, NOW);
    expect(m.valueTWD).toBe(0);
    expect(m.costTWD).toBe(30000);
    expect(m.unrealizedPct).toBeNull();
    expect(m.annualized).toBeNull();
  });
});

describe('mergeBySymbol', () => {
  it('同代號合併,購買日取最早,不改動原資料', () => {
    const a: StockItem = { id: '1', symbol: '0050.TW', shares: 1000, avgCost: 100, purchaseDate: '2025-05-01' };
    const b: StockItem = { id: '2', symbol: '0050.TW', shares: 500, avgCost: 60, purchaseDate: '2024-01-01' };
    const c: StockItem = { id: '3', symbol: '2330.TW', shares: 1, avgCost: 1 };
    const out = mergeBySymbol([a, b, c]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: '0050.TW', shares: 1500, avgCost: 160, purchaseDate: '2024-01-01' });
    expect(a.shares).toBe(1000);
  });
});

describe('nhiPremium', () => {
  it('單次給付達 2 萬元時以全額計收,未達不收', () => {
    expect(nhiPremium(19_999)).toBe(0);
    expect(nhiPremium(20_000)).toBeCloseTo(422);
  });

  it('單次超過 1,000 萬元的部分不計', () => {
    expect(nhiPremium(15_000_000)).toBeCloseTo(211_000);
  });
});

describe('nhiSummary', () => {
  const rec = (date: string, dps: number, shares: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
    ({ id: date, symbol: 'X', date, dividendPerShare: dps, shares, currency: 'TWD', source: 'auto', ...extra });
  it('只計當年台股現金股利,單筆達 2 萬才收補充保費', () => {
    const s = nhiSummary([
      rec('2026-01-10', 30, 1000),   // 30,000 → 收
      rec('2026-07-10', 10, 1000),   // 10,000 → 不收
      rec('2025-07-10', 30, 1000),   // 去年
      rec('2026-03-10', 30, 1000, { currency: 'USD' }),
      rec('2026-04-10', 30, 1000, { type: 'stock' }),
    ], 2026);
    expect(s.count).toBe(1);
    expect(s.premium).toBeCloseTo(633);
    expect(s.totalTWD).toBe(40000);
  });
});

describe('holdingDaysSince', () => {
  it('無日期回 null', () => {
    expect(holdingDaysSince(undefined, NOW)).toBeNull();
    expect(holdingDaysSince('2026-11-02', NOW)).toBe(30);
  });
});
