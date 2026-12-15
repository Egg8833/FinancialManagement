import { describe, it, expect } from 'vitest';
import { estimateRefinance } from './refinance';

const loan = { principal: 1_200_000, interestRate: 3, remainingPeriods: 120, monthlyPayment: 11_587 };

describe('estimateRefinance', () => {
  it('沒有費用時,淨節省等於利息差', () => {
    const r = estimateRefinance(loan, 2)!;
    expect(r.newPayment).toBe(11_042);
    expect(r.monthlySaving).toBe(545);
    expect(r.interestSaving).toBeGreaterThan(60_000);
    expect(r.netSaving).toBe(r.interestSaving);
    expect(r.breakEvenMonths).toBe(0);
  });

  it('違約金與開辦費從節省中扣除,並算出幾個月回本', () => {
    const r = estimateRefinance(loan, 2, 10_900)!;
    expect(r.netSaving).toBe(r.interestSaving - 10_900);
    expect(r.breakEvenMonths).toBe(20);
  });

  it('費用高於省下的利息時,淨節省為負', () => {
    expect(estimateRefinance(loan, 2.9, 50_000)!.netSaving).toBeLessThan(0);
  });

  it('每月沒有變少時不會回本', () => {
    expect(estimateRefinance(loan, 4, 10_000)!.breakEvenMonths).toBeNull();
  });

  it('利率無效時回 null;費用填負數視為 0', () => {
    for (const rate of [NaN, 0, -1, 100]) expect(estimateRefinance(loan, rate)).toBeNull();
    const r = estimateRefinance(loan, 2, -500)!;
    expect(r.netSaving).toBe(r.interestSaving);
  });
});
