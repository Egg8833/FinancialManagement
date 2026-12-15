import { describe, it, expect } from 'vitest';
import { netWorthForYear, cashflowForYear, dividendsForYear, realizedForYear, holdingsForYear } from './annualReview';
import type { AssetSnapshot, DividendRecord, SoldStockItem, StockItem } from '../types';

const snap = (date: string, netWorth: number): AssetSnapshot =>
  ({ id: date, date, netWorth, totalAssets: netWorth, totalLiabilities: 0 });

describe('netWorthForYear', () => {
  const snaps = [snap('2025-12-31', 100), snap('2026-01-15', 110), snap('2026-01-31', 120), snap('2026-02-28', 90), snap('2026-03-31', 150)];

  it('起點為去年最後一筆,今年用目前淨資產為終點', () => {
    const r = netWorthForYear(snaps, 2026, { currentNetWorth: 200, today: '2026-12-02' })!;
    expect(r.start).toBe(100);
    expect(r.end).toBe(200);
    expect(r.delta).toBe(100);
    expect(r.pct).toBe(100);
    expect(r.monthly).toEqual([
      { month: 1, netWorth: 120 }, { month: 2, netWorth: 90 }, { month: 3, netWorth: 150 }, { month: 12, netWorth: 200 },
    ]);
    expect(r.bestMonth).toEqual({ month: 3, delta: 60 });
    expect(r.worstMonth).toEqual({ month: 2, delta: -30 });
  });

  it('過去年度以該年最後一筆快照為終點', () => {
    const r = netWorthForYear(snaps, 2026, { currentNetWorth: 999, today: '2027-01-05' })!;
    expect(r.end).toBe(150);
    expect(r.endDate).toBe('2026-03-31');
  });

  it('沒有去年快照時以今年第一筆為起點', () => {
    const r = netWorthForYear(snaps.slice(1), 2026, { currentNetWorth: 110, today: '2026-12-02' })!;
    expect(r.start).toBe(110);
    expect(r.delta).toBe(0);
  });

  it('只有今天一筆快照時為 null(無從比較)', () => {
    expect(netWorthForYear([snap('2026-12-02', 5)], 2026, { currentNetWorth: 5, today: '2026-12-02' })).toBeNull();
  });

  it('沒有任何快照時為 null', () => {
    expect(netWorthForYear([], 2026, { currentNetWorth: 1, today: '2026-12-02' })).toBeNull();
  });
});

describe('cashflowForYear', () => {
  const template = {
    income: [{ id: 'i', name: '薪水', amount: 100, category: 'General', isRecurring: true }],
    expense: [{ id: 'e', name: '房租', amount: 40, category: 'General', isRecurring: true, customCategory: '居住' }],
  };
  it('今年只算到本月,含月紀錄覆寫(無紀錄的月份沿用前月)、一次性項目與貸款', () => {
    const r = cashflowForYear({
      year: 2026, today: '2026-03-10',
      sources: {
        template,
        monthlyRecords: { '2026-02': { income: [{ ...template.income[0], amount: 200 }], expense: template.expense } },
        entries: [
          { id: 'a', year: 2026, month: 1, name: '年終', amount: 50, category: 'bonus' },
          { id: 'b', year: 2026, month: 3, name: '旅遊', amount: 30, category: 'travel' },
          { id: 'c', year: 2025, month: 3, name: '舊的', amount: 999, category: 'travel' },
        ],
        interestIncome: 0, borrowInterest: 0, loanPayments: 10,
      },
    });
    expect(r.months).toBe(3);
    // 1 月用範本;2 月有紀錄;3 月沒有紀錄,沿用 2 月
    expect(r.income).toBe(100 + 50 + 200 + 200);
    expect(r.expense).toBe((40 + 10) * 3 + 30);
    expect(r.savingsRate).toBeCloseTo(((550 - 180) / 550) * 100);
    expect(r.topExpenseCategories[0]).toEqual({ name: '居住', amount: 120 });
  });

  it('支出類別包含質押利息,各類加總等於年度支出', () => {
    const r = cashflowForYear({
      year: 2026, today: '2026-02-10',
      sources: { template, monthlyRecords: {}, entries: [], interestIncome: 0, borrowInterest: 7, loanPayments: 10 },
    });
    expect(r.topExpenseCategories).toContainEqual({ name: '質押利息', amount: 14 });
    expect(r.topExpenseCategories.reduce((s, c) => s + c.amount, 0)).toBe(r.expense);
  });

  it('未來年度沒有月份', () => {
    const r = cashflowForYear({
      year: 2027, today: '2026-03-10',
      sources: { template, monthlyRecords: {}, entries: [], interestIncome: 0, borrowInterest: 0, loanPayments: 0 },
    });
    expect(r.months).toBe(0);
    expect(r.savingsRate).toBeNull();
  });
});

describe('dividendsForYear', () => {
  const rec = (symbol: string, date: string, dps: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
    ({ id: symbol + date, symbol, date, dividendPerShare: dps, shares: 100, currency: 'TWD', source: 'auto', ...extra });
  it('只計該年現金股利,美元換匯', () => {
    const r = dividendsForYear([
      rec('0050.TW', '2026-01-20', 1),
      rec('AAPL', '2026-05-10', 0.5, { currency: 'USD' }),
      rec('0050.TW', '2025-07-20', 1),
      rec('2330.TW', '2026-07-20', 1, { type: 'stock' }),
    ], 2026, 30);
    expect(r.total).toBe(100 + 1500);
    expect(r.count).toBe(2);
    expect(r.bySymbol[0]).toEqual({ symbol: 'AAPL', amount: 1500 });
  });
});

describe('realizedForYear', () => {
  const base = { id: 'x', avgCost: 1000, shares: 10 } as const;
  it('含稅費,舊版移除標記為估算', () => {
    const sold = [
      { ...base, symbol: '2330.TW', removedDate: '2026-04-01T00:00:00Z', exitPrice: 120, exitCurrency: 'TWD', kind: 'sell', sellFee: 20, sellTax: 30 },
      { ...base, symbol: 'AAPL', removedDate: '2026-05-01T00:00:00Z', exitPrice: 90, exitCurrency: 'USD' },
      { ...base, symbol: 'OLD', removedDate: '2025-05-01T00:00:00Z', exitPrice: 90 },
    ] as SoldStockItem[];
    const r = realizedForYear(sold, 2026, 30);
    expect(r.trades).toEqual([
      { symbol: '2330.TW', profit: 150, date: '2026-04-01', estimated: false },
      { symbol: 'AAPL', profit: -3000, date: '2026-05-01', estimated: true },
    ]);
    expect(r.total).toBe(-2850);
  });
});

describe('holdingsForYear', () => {
  it('今年買的以成本為基準,其餘以年初價', () => {
    const stocks = [
      { id: '1', symbol: '2330.TW', shares: 10, avgCost: 500, purchaseDate: '2020-01-01' },
      { id: '2', symbol: '0050.TW', shares: 10, avgCost: 1000, purchaseDate: '2026-06-01' },
      { id: '3', symbol: 'NOQ.TW', shares: 10, avgCost: 1000 },
    ] as StockItem[];
    const r = holdingsForYear({
      stocks, year: 2026, usdToTwd: 30,
      quotes: { '2330.TW': { price: 150, changePercent: 0, currency: 'TWD' }, '0050.TW': { price: 90, changePercent: 0, currency: 'TWD' } },
      startPrices: { '2330.TW': 100, '0050.TW': 50 },
    });
    expect(r).toEqual([
      { id: '1', symbol: '2330.TW', pct: 50, profitTWD: 500, basis: 'year-start' },
      { id: '2', symbol: '0050.TW', pct: -10, profitTWD: -100, basis: 'cost' },
    ]);
  });

  it('不同帳戶的同一檔股票合併為一筆', () => {
    const stocks = [
      { id: 'a', symbol: '2330.TW', shares: 10, avgCost: 500, purchaseDate: '2020-01-01' },
      { id: 'b', symbol: '2330.TW', shares: 10, avgCost: 1200, purchaseDate: '2026-06-01' },
    ] as StockItem[];
    const r = holdingsForYear({
      stocks, year: 2026, usdToTwd: 30,
      quotes: { '2330.TW': { price: 150, changePercent: 0, currency: 'TWD' } },
      startPrices: { '2330.TW': 100 },
    });
    // 基準 1000 + 1200 = 2200,期末 1500 + 1500 = 3000
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 'a', symbol: '2330.TW', profitTWD: 800, basis: 'mixed' });
    expect(r[0].pct).toBeCloseTo((800 / 2200) * 100);
  });
});
