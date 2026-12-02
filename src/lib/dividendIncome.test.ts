import { describe, it, expect } from 'vitest';
import type { AnnualEntry, DividendRecord } from '../types';
import { autoDividendEntries, isAutoEntry, withDividendIncome } from './dividendIncome';

const rec = (symbol: string, date: string, dps: number, shares: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
  ({ id: symbol + date, symbol, date, dividendPerShare: dps, shares, currency: 'TWD', source: 'auto', type: 'cash', ...extra });

describe('autoDividendEntries', () => {
  it('現金股利依除息月份轉為收入,美股換匯,配股不計', () => {
    const out = autoDividendEntries([
      rec('0050.TW', '2026-01-22', 1, 4000),
      rec('AAPL', '2026-02-09', 0.26, 20, { currency: 'USD' }),
      rec('2330.TW', '2026-03-17', 0.5, 1000, { type: 'stock' }),
    ], 32, []);
    expect(out.map(e => [e.name, e.year, e.month, e.amount])).toEqual([
      ['0050 股利', 2026, 1, 4000],
      ['AAPL 股利', 2026, 2, 166],
    ]);
    expect(out.every(isAutoEntry)).toBe(true);
    expect(out[0].category).toBe('dividend');
  });

  it('該月已手動記股利收入時不自動加入(避免重複)', () => {
    const manual: AnnualEntry[] = [{ id: 'm', year: 2026, month: 1, name: '股利', amount: 4000, category: 'dividend' }];
    const out = autoDividendEntries([rec('0050.TW', '2026-01-22', 1, 4000), rec('0050.TW', '2026-07-21', 0.6, 4000)], 32, manual);
    expect(out.map(e => e.month)).toEqual([7]);
  });

  it('其他類別的手動收入不影響', () => {
    const manual: AnnualEntry[] = [{ id: 'm', year: 2026, month: 1, name: '年終', amount: 50000, category: 'bonus' }];
    const all = withDividendIncome(manual, [rec('0050.TW', '2026-01-22', 1, 4000)], 32);
    expect(all).toHaveLength(2);
    expect(isAutoEntry(all[0])).toBe(false);
  });
});
