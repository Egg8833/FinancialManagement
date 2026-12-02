import { describe, it, expect } from 'vitest';
import { netWorthChange, stockDayChange, nextDateForDay, nextPayment, upcomingDividends, daysBetween } from './todaySummary';
import type { AssetSnapshot, LoanItem, StakingItem, StockItem, DividendRecord } from '../types';

const snap = (date: string, netWorth: number): AssetSnapshot =>
  ({ id: date, date, netWorth, totalAssets: netWorth, totalLiabilities: 0 });

describe('netWorthChange', () => {
  it('與今天以前最近一筆快照比較,忽略今天的快照', () => {
    const r = netWorthChange([snap('2026-11-30', 100), snap('2026-12-01', 120), snap('2026-12-02', 999)], 150, '2026-12-02');
    expect(r).toEqual({ delta: 30, baseDate: '2026-12-01' });
  });
  it('沒有過去快照時回傳 null', () => {
    expect(netWorthChange([snap('2026-12-02', 1)], 5, '2026-12-02')).toBeNull();
  });
});

describe('stockDayChange', () => {
  const stocks = [
    { id: '1', symbol: '2330.TW', shares: 1000, avgCost: 0 },
    { id: '2', symbol: 'AAPL', shares: 10, avgCost: 0 },
  ] as StockItem[];
  it('依漲跌幅回推昨收,美股換匯', () => {
    const r = stockDayChange(stocks, {
      '2330.TW': { price: 110, changePercent: 10, currency: 'TWD' },
      AAPL: { price: 100, changePercent: 0, currency: 'USD' },
    }, 30)!;
    expect(r.amount).toBeCloseTo(10_000);
    expect(r.pct).toBeCloseTo((10_000 / (100_000 + 30_000)) * 100);
    expect(r.quoted).toBe(2);
  });
  it('沒有任何報價時回傳 null', () => {
    expect(stockDayChange(stocks, {}, 30)).toBeNull();
  });
});

describe('nextDateForDay', () => {
  it('本月尚未到 → 本月', () => expect(nextDateForDay(15, '2026-12-02')).toBe('2026-12-15'));
  it('本月已過 → 下月', () => expect(nextDateForDay(1, '2026-12-02')).toBe('2027-01-01'));
  it('月底夾到最後一天', () => expect(nextDateForDay(31, '2027-02-10')).toBe('2027-02-28'));
  it('當天算今天', () => expect(nextDateForDay(2, '2026-12-02')).toBe('2026-12-02'));
});

describe('nextPayment', () => {
  const loan = (p: Partial<LoanItem>): LoanItem => ({
    id: 'l', name: '房貸', bank: '', principal: 1, interestRate: 1, monthlyPayment: 1000,
    paymentDay: 10, remainingPeriods: 10, loanType: 'installment', originalPeriods: 10, ...p,
  });
  it('取最早的一筆(貸款與質押到期混合)', () => {
    const staking = [{ id: 's', name: '質押', protocol: '', amount: 0, value: 50000, apy: 2, stakingType: 'borrow', repayDate: '2026-12-05' }] as StakingItem[];
    const r = nextPayment([loan({ nextPaymentDate: '2026-12-10' })], staking, '2026-12-02');
    expect(r).toEqual({ name: '質押', date: '2026-12-05', amount: 50000, kind: 'pledge' });
  });
  it('已逾期未記錄還款視為今天', () => {
    expect(nextPayment([loan({ nextPaymentDate: '2026-11-10' })], [], '2026-12-02')?.date).toBe('2026-12-02');
  });
  it('沒有 nextPaymentDate 時以扣款日推算', () => {
    expect(nextPayment([loan({})], [], '2026-12-12')?.date).toBe('2027-01-10');
  });
  it('已繳清的分期不列入', () => {
    expect(nextPayment([loan({ remainingPeriods: 0 })], [], '2026-12-02')).toBeNull();
  });
});

describe('upcomingDividends', () => {
  const rec = (symbol: string, date: string, dps: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
    ({ id: symbol + date, symbol, date, dividendPerShare: dps, shares: 1, currency: 'TWD', source: 'auto', ...extra });
  const stocks = [{ id: '1', symbol: '0050.TW', shares: 2000, avgCost: 0 }, { id: '2', symbol: 'AAPL', shares: 10, avgCost: 0 }] as StockItem[];

  it('去年同期 + 1 年落在期間內,用目前股數估算', () => {
    const r = upcomingDividends([
      rec('0050.TW', '2025-12-20', 1),
      rec('0050.TW', '2025-07-20', 1),        // 不在期間
      rec('AAPL', '2025-12-10', 0.25, { currency: 'USD' }),
      rec('2330.TW', '2025-12-15', 5),        // 已不持有
      rec('0050.TW', '2025-12-25', 9, { type: 'stock' }), // 股票股利略過
    ], stocks, 30, '2026-12-02');
    expect(r).toEqual([
      { symbol: 'AAPL', estDate: '2026-12-10', amountTWD: 75 },
      { symbol: '0050.TW', estDate: '2026-12-20', amountTWD: 2000 },
    ]);
  });
});

describe('daysBetween', () => {
  it('跨月', () => expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2));
});
