import { describe, it, expect } from 'vitest';
import { estimateIncomeTax, looksLikeMortgage, taxRulesFor, type IncomeTaxInput } from './incomeTax';

const base: IncomeTaxInput = {
  salary: 1_000_000, spouseSalary: 0, married: false, dependents: 0,
  interestIncome: 0, dividends: 0, insurancePremiums: 0, mortgageInterest: 0, otherItemized: 0,
};

describe('estimateIncomeTax', () => {
  it('單身薪資 100 萬:免稅額 + 標準扣除 + 薪資特別扣除', () => {
    const r = estimateIncomeTax(base, 2025);
    expect(r.useItemized).toBe(false);
    // 1,000,000 − 97,000 − 131,000 − 218,000 = 554,000 → 5% = 27,700
    expect(r.netIncome).toBe(554_000);
    expect(r.tax).toBe(27_700);
  });

  it('2026 年所得採 115 年度公告的扣除額', () => {
    // 1,000,000 − 101,000 − 136,000 − 227,000 = 536,000 → 5% = 26,800
    expect(estimateIncomeTax(base, 2026)).toMatchObject({ netIncome: 536_000, tax: 26_800 });
    expect(estimateIncomeTax({ ...base, married: true }, 2026).standard).toBe(272_000);
  });

  it('還沒公告的年度沿用最新規定,太早的年度用最舊的', () => {
    expect(taxRulesFor(2026).rocYear).toBe(115);
    expect(taxRulesFor(2030).rocYear).toBe(115);
    expect(taxRulesFor(2025).rocYear).toBe(114);
    expect(taxRulesFor(2020).rocYear).toBe(114);
  });

  it('房貸利息先扣儲蓄投資特別扣除、上限 30 萬;保險費每人 2.4 萬;列舉高於標準就採列舉', () => {
    const r = estimateIncomeTax({
      ...base, married: true, spouseSalary: 800_000, dependents: 1,
      interestIncome: 20_000, insurancePremiums: 100_000, mortgageInterest: 400_000,
    }, 2025);
    expect(r.people).toBe(3);
    expect(r.itemized.insurance).toBe(72_000);
    expect(r.itemized.mortgage).toBe(300_000);
    expect(r.savingsDeduction).toBe(20_000);
    expect(r.useItemized).toBe(true);
    expect(r.itemizedGain).toBe(372_000 - 262_000);
  });

  it('股利合併計稅抵減後可能退稅', () => {
    const r = estimateIncomeTax({ ...base, salary: 300_000, dividends: 200_000 }, 2025);
    expect(r.netIncome).toBe(0);
    expect(r.dividend.better).toBe('combined');
    expect(r.tax).toBeLessThan(0);
  });

  it('房貸名稱判斷', () => {
    expect(looksLikeMortgage('房屋貸款')).toBe(true);
    expect(looksLikeMortgage('信貸A')).toBe(false);
  });
});
