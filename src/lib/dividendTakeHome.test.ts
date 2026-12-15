import { describe, it, expect } from 'vitest';
import { dividendTakeHome } from './dividendTakeHome';
import { compareDividendTax } from './dividendTax';
import type { DividendRecord } from '../types';

const rec = (date: string, amount: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
  ({ id: date, symbol: '0056.TW', date, dividendPerShare: amount / 1000, shares: 1000, currency: 'TWD', source: 'auto', ...extra });

const taxOf = (other: number, dividends: number) => {
  const r = compareDividendTax(other, dividends);
  return Math.min(r.combinedTax, r.separateTax);
};

describe('dividendTakeHome', () => {
  it('現金股利扣掉因股利增加的所得稅與補充保費', () => {
    // 淨額 100 萬(12% 級距),股利 20 萬:24,000 − 17,000 = 多繳 7,000;補充保費 200,000 × 2.11%
    const r = dividendTakeHome([rec('2026-01-20', 100_000), rec('2026-07-20', 100_000)], 2026, 1_000_000, taxOf(1_000_000, 200_000));
    expect(r).toEqual({ cash: 200_000, extraTax: 7_000, nhi: 4_220, takeHome: 188_780 });
  });

  it('低稅率時股利可抵減其他所得稅,到手可能多於股利', () => {
    const r = dividendTakeHome([rec('2026-01-20', 10_000)], 2026, 400_000, taxOf(400_000, 10_000));
    // 500 − 850 = −350;單次未達 2 萬元不收補充保費
    expect(r).toEqual({ cash: 10_000, extraTax: -350, nhi: 0, takeHome: 10_350 });
  });

  it('只計當年的台股現金股利', () => {
    const r = dividendTakeHome([
      rec('2026-01-20', 10_000), rec('2025-01-20', 50_000),
      rec('2026-02-20', 50_000, { currency: 'USD' }), rec('2026-03-20', 50_000, { type: 'stock' }),
    ], 2026, 0, 0);
    expect(r).toEqual({ cash: 10_000, extraTax: 0, nhi: 0, takeHome: 10_000 });
  });
});
