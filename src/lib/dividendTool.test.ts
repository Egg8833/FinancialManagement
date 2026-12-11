import { describe, it, expect } from 'vitest';
import { dividendToolResult, lastYearPayments, splitPayments } from './dividendTool';

const person = { salary: 900_000, spouseSalary: 0, married: false, dependents: 0, year: 2026 };

describe('dividendToolResult', () => {
  it('股利讓所得稅增加多少、補充保費與實拿金額', () => {
    const r = dividendToolResult({ ...person, payments: [50_000, 50_000, 50_000, 50_000] })!;
    // 淨額 900,000 − 101,000 − 136,000 − 227,000 = 436,000,本來要繳 21,800
    // 合併:(436,000 + 200,000) → 33,620 − 17,000 = 16,620 → 股利反而少繳 5,180
    expect(r.dividends).toBe(200_000);
    expect(r.tax.dividend.better).toBe('combined');
    expect(r.extraTax).toBe(-5_180);
    expect(r.nhi).toBe(4_220);
    expect(r.nhiCount).toBe(4);
    expect(r.takeHome).toBe(200_000 + 5_180 - 4_220);
  });

  it('補充保費逐次判斷:單次未達 2 萬元不扣', () => {
    expect(dividendToolResult({ ...person, payments: [19_999, 20_000] })).toMatchObject({ nhi: 422, nhiCount: 1 });
  });

  it('高所得時分開計稅較省', () => {
    const r = dividendToolResult({ ...person, salary: 8_000_000, payments: [1_000_000] })!;
    expect(r.tax.dividend.better).toBe('separate');
    expect(r.extraTax).toBe(280_000);
  });

  it('沒有股利時沒有結果', () => {
    expect(dividendToolResult({ ...person, payments: [] })).toBeNull();
    expect(dividendToolResult({ ...person, payments: [0] })).toBeNull();
  });
});

describe('splitPayments', () => {
  it('全年股利平均分成幾次,加總不變', () => {
    expect(splitPayments(100_000, 4)).toEqual([25_000, 25_000, 25_000, 25_000]);
    expect(splitPayments(100, 3).reduce((a, b) => a + b, 0)).toBe(100);
    expect(splitPayments(0, 4)).toEqual([]);
  });
});

describe('lastYearPayments', () => {
  it('只取最近一年的除息,每次金額 = 每股股利 × 股數', () => {
    const history = [
      { date: '2025-12-10', dividendPerShare: 1 },
      { date: '2025-12-11', dividendPerShare: 2 },
      { date: '2026-07-01', dividendPerShare: 0.866 },
    ];
    expect(lastYearPayments(history, 10_000, '2026-12-10')).toEqual([20_000, 8_660]);
  });
});
