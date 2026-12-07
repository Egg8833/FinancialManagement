import { describe, it, expect } from 'vitest';
import { progressiveTax, marginalRate, domesticDividends, compareDividendTax } from './dividendTax';
import type { DividendRecord } from '../types';

describe('dividendTax', () => {
  it('累進稅額', () => {
    expect(progressiveTax(0)).toBe(0);
    expect(progressiveTax(500_000)).toBe(25_000);
    // 610,000×5% + 390,000×12%
    expect(progressiveTax(1_000_000)).toBe(30_500 + 46_800);
    expect(progressiveTax(-1)).toBe(0);
  });

  it('邊際稅率', () => {
    expect(marginalRate(610_000)).toBe(0.05);
    expect(marginalRate(610_001)).toBe(0.12);
    expect(marginalRate(9_000_000)).toBe(0.4);
  });

  it('只計當年台幣股利(含股票股利)', () => {
    const r = (o: Partial<DividendRecord>): DividendRecord => ({
      id: 'x', symbol: '2330.TW', date: '2026-07-10', dividendPerShare: 4, shares: 1000, currency: 'TWD', source: 'auto', ...o,
    });
    expect(domesticDividends([
      r({}), r({ type: 'stock', dividendPerShare: 1 }), r({ currency: 'USD' }), r({ date: '2025-07-10' }),
    ], 2026)).toBe(5000);
  });

  it('低所得:合併計稅較省,可退稅', () => {
    const res = compareDividendTax(300_000, 200_000);
    // 合併:500,000×5% − 17,000 = 8,000;分開:15,000 + 56,000 = 71,000
    expect(res.combinedTax).toBe(8_000);
    expect(res.credit).toBe(17_000);
    expect(res.separateTax).toBe(71_000);
    expect(res.better).toBe('combined');
    expect(res.saving).toBe(63_000);
  });

  it('高所得、高股利:分開計稅較省;抵減上限 8 萬', () => {
    const res = compareDividendTax(6_000_000, 3_000_000);
    expect(res.credit).toBe(80_000);
    expect(res.better).toBe('separate');
    expect(res.marginalWithDividends).toBe(0.4);
  });
});
