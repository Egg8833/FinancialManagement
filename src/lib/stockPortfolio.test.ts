import { describe, it, expect } from 'vitest';
import type { DividendRecord, StockItem, StockQuote } from '../types';
import { filterSortHoldings, groupByPlatform, platformOf, portfolioTotals, type HoldingView } from './stockPortfolio';

// avgCost 為該筆持股的總成本(原幣別)
const item = (id: string, symbol: string, shares: number, avgCost: number, platform?: string): StockItem =>
  ({ id, symbol, shares, avgCost, platform });

const quotes: Record<string, StockQuote> = {
  '2330.TW': { price: 110, changePercent: 10, currency: 'TWD' },   // 昨收 100
  AAPL: { price: 20, changePercent: -20, currency: 'USD' },        // 昨收 25
};

const items = [
  item('a', '2330.TW', 1000, 100_000, '國泰'),
  item('b', 'AAPL', 10, 300, '富邦 '),
  item('c', '0050.TW', 100, 5_000),            // 沒有報價:市值以成本計
];

describe('portfolioTotals', () => {
  it('市值、成本、今日漲跌、報酬率(美股換台幣)', () => {
    const t = portfolioTotals(items, quotes, 30, []);
    expect(t.totalCostTWD).toBe(100_000 + 300 * 30 + 5_000);
    expect(t.totalValueTWD).toBe(110_000 + 20 * 10 * 30 + 5_000);
    expect(t.todayChangeTWD).toBeCloseTo(10 * 1000 - 5 * 10 * 30);
    expect(t.totalProfitTWD).toBe(t.totalValueTWD - t.totalCostTWD);
    expect(t.profitPercent).toBeCloseTo((t.totalProfitTWD / t.totalCostTWD) * 100);
    expect(t.sellCostsTWD).toBeGreaterThan(0);
  });

  it('已收現金股利依股數分攤,計入含息報酬;股票股利不計', () => {
    const divs: DividendRecord[] = [
      { id: 'd1', symbol: '2330.TW', date: '2026-01-01', dividendPerShare: 5, shares: 1000, currency: 'TWD', source: 'auto' },
      { id: 'd2', symbol: '2330.TW', date: '2026-02-01', dividendPerShare: 1, shares: 1000, currency: 'TWD', source: 'auto', type: 'stock' },
      { id: 'd3', symbol: 'MSFT', date: '2026-01-01', dividendPerShare: 1, shares: 1, currency: 'USD', source: 'auto' },
    ];
    const t = portfolioTotals(items, quotes, 30, divs);
    expect(t.dividendByItem.get('a')).toBe(5_000);
    expect(t.totalDividendsTWD).toBe(5_000); // 已不持有的 MSFT 不計
    expect(t.totalReturnTWD).toBe(t.totalProfitTWD + 5_000);
  });

  it('沒有持股時全部為 0,不會除以 0', () => {
    const t = portfolioTotals([], {}, 30, []);
    expect(t.totalValueTWD).toBe(0);
    expect(t.profitPercent).toBe(0);
    expect(t.totalReturnPct).toBe(0);
  });
});

describe('filterSortHoldings / groupByPlatform', () => {
  const view = (v: Partial<HoldingView>): HoldingView => ({ market: 'all', platform: 'all', sortKey: 'default', sortDir: 'desc', ...v });

  it('預設保持原順序', () => {
    expect(filterSortHoldings(items, quotes, 30, view({})).map(i => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('依市場與證券戶篩選(證券戶名稱去空白,未填為未分類)', () => {
    expect(filterSortHoldings(items, quotes, 30, view({ market: '台股' })).map(i => i.id)).toEqual(['a', 'c']);
    expect(filterSortHoldings(items, quotes, 30, view({ market: '海外' })).map(i => i.id)).toEqual(['b']);
    expect(filterSortHoldings(items, quotes, 30, view({ platform: '富邦' })).map(i => i.id)).toEqual(['b']);
    expect(filterSortHoldings(items, quotes, 30, view({ platform: '未分類' })).map(i => i.id)).toEqual(['c']);
  });

  it('依市值、報酬率、今日漲跌排序,可切換方向', () => {
    expect(filterSortHoldings(items, quotes, 30, view({ sortKey: 'value' })).map(i => i.id)).toEqual(['a', 'b', 'c']);
    expect(filterSortHoldings(items, quotes, 30, view({ sortKey: 'value', sortDir: 'asc' })).map(i => i.id)).toEqual(['c', 'b', 'a']);
    expect(filterSortHoldings(items, quotes, 30, view({ sortKey: 'return' })).map(i => i.id)).toEqual(['a', 'c', 'b']); // +10%、0%、−33%
    expect(filterSortHoldings(items, quotes, 30, view({ sortKey: 'change' })).map(i => i.id)).toEqual(['a', 'c', 'b']);
  });

  it('不改動傳入的陣列', () => {
    const copy = [...items];
    filterSortHoldings(items, quotes, 30, view({ sortKey: 'value', sortDir: 'asc' }));
    expect(items).toEqual(copy);
  });

  it('依證券戶分組並保持出現順序', () => {
    const g = groupByPlatform([...items, item('d', '2317.TW', 1, 1, '國泰')]);
    expect([...g.keys()]).toEqual(['國泰', '富邦', '未分類']);
    expect(g.get('國泰')!.map(i => i.id)).toEqual(['a', 'd']);
    expect(platformOf({ platform: '  ' })).toBe('未分類');
  });
});
