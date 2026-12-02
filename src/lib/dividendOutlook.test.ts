import { describe, it, expect } from 'vitest';
import type { DividendRecord } from '../types';
import { buildDividendOutlook, dueReminders, markReminded, reminderKey } from './dividendOutlook';

const rec = (symbol: string, date: string, dps: number, shares: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
  ({ id: symbol + date, symbol, date, dividendPerShare: dps, shares, currency: 'TWD', source: 'auto', type: 'cash', ...extra });

describe('buildDividendOutlook', () => {
  const base = {
    stocks: [{ symbol: '2330.TW', shares: 1000 }, { symbol: 'VOO', shares: 10 }],
    currencies: { '2330.TW': 'TWD', 'VOO': 'USD' } as Record<string, 'TWD' | 'USD'>,
    names: { '2330.TW': '台積電' },
    usdToTwd: 30,
    today: '2026-12-02',
  };

  it('本月已收只計現金股利;未來 30 天含已公告與推估,換算 TWD', () => {
    const o = buildDividendOutlook({
      ...base,
      records: [
        rec('0056.TW', '2026-12-01', 1, 2000),
        rec('0056.TW', '2026-11-20', 1, 2000),            // 上個月
        rec('2330.TW', '2026-12-01', 1, 10, { type: 'stock' }), // 配股
        rec('AAPL', '2026-12-01', 2, 10, { currency: 'USD' }),
      ],
      data: {
        announced: { '2330.TW': { exDate: '2026-12-10', dividendPerShare: 7 } },
        history: { 'VOO': [{ date: '2025-12-20', dividendPerShare: 1.8 }, { date: '2026-09-28', dividendPerShare: 1.9 }] },
      },
    });
    expect(o.received.map(r => [r.symbol, r.amountTWD])).toEqual([['0056.TW', 2000], ['AAPL', 600]]);
    expect(o.receivedTotal).toBe(2600);
    expect(o.upcoming.map(n => [n.symbol, n.exDate, n.amountTWD, n.announced])).toEqual([
      ['2330.TW', '2026-12-10', 7000, true],
      ['VOO', '2026-12-20', 540, false], // 去年同期 1.8 × 10 股 × 30
    ]);
    expect(o.upcoming[0].name).toBe('台積電');
    expect(o.upcomingTotal).toBe(7540);
  });
});

describe('除息提醒', () => {
  const item = (symbol: string, exDate: string) =>
    ({ symbol, exDate, dividendPerShare: 1, shares: 1, amountTWD: 1, announced: true });

  it('只提醒 3 天內、尚未寄過的(今天除息的不提醒)', () => {
    const list = [item('A', '2026-12-02'), item('B', '2026-12-03'), item('C', '2026-12-05'), item('D', '2026-12-06')];
    expect(dueReminders(list, '2026-12-02', []).map(n => n.symbol)).toEqual(['B', 'C']);
    expect(dueReminders(list, '2026-12-02', ['B:2026-12-03']).map(n => n.symbol)).toEqual(['C']);
  });

  it('記錄已寄出並清掉過期的', () => {
    const sent = markReminded(['OLD:2026-11-01', 'B:2026-12-03'], [item('C', '2026-12-05')], '2026-12-02');
    expect(sent).toEqual(['B:2026-12-03', 'C:2026-12-05']);
    expect(reminderKey(item('X.TW', '2027-01-01'))).toBe('X.TW:2027-01-01');
  });
});
