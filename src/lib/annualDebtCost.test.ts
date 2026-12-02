import { describe, it, expect } from 'vitest';
import type { LoanItem, StakingItem } from '../types';
import { annualDebtCost, loanPaymentsForYear, pledgeInterestForYear } from './annualDebtCost';
import { closeStaking, isActive, reopenStaking, repayStaking } from './debtRepayment';

const TODAY = '2026-12-02';

const pledge = (extra: Partial<StakingItem> = {}): StakingItem => ({
  id: 'p1', name: '台積電質押', protocol: '元大', amount: 1_000_000, value: 1_000_000, apy: 2.5,
  stakingType: 'borrow', ...extra,
});

describe('pledgeInterestForYear', () => {
  it('整年借款:本金 × 年利率', () => {
    const r = pledgeInterestForYear(pledge({ borrowDate: '2025-06-01' }), 2026, TODAY);
    expect(r.days).toBe(365);
    expect(r.interest).toBeCloseTo(25_000);
    // 截至 12/2 共 336 天
    expect(r.interestToDate).toBeCloseTo(25_000 * 336 / 365);
  });

  it('年中借款、年中還款:只算區間內天數', () => {
    const r = pledgeInterestForYear(pledge({ borrowDate: '2026-04-01', repayDate: '2026-09-30' }), 2026, TODAY);
    expect(r.days).toBe(183);
    expect(r.interest).toBeCloseTo(1_000_000 * 0.025 * 183 / 365);
  });

  it('借款日之前的年份為 0;沒填借款日不計往年', () => {
    expect(pledgeInterestForYear(pledge({ borrowDate: '2026-04-01' }), 2025, TODAY).days).toBe(0);
    expect(pledgeInterestForYear(pledge(), 2025, TODAY).days).toBe(0);
    expect(pledgeInterestForYear(pledge(), 2026, TODAY).days).toBe(365);
  });
});

describe('loanPaymentsForYear', () => {
  // 50 萬、年利率 3%、60 期,已繳 10 期,下次繳款 2026-03-10 → 今年 3~12 月共 10 期
  const loan: LoanItem = {
    id: 'l1', name: '信貸', bank: '國泰', principal: 420_000, initialPrincipal: 500_000, interestRate: 3,
    monthlyPayment: 8_985, paymentDay: 10, remainingPeriods: 50, loanType: 'installment', originalPeriods: 60,
    nextPaymentDate: '2026-03-10',
  };

  it('落在該年度的期數加總;本金 + 利息 = 總還款', () => {
    const r = loanPaymentsForYear(loan, 2026, TODAY);
    // 已繳 10 期 = 2025-05 ~ 2026-02,今年 1、2 月 + 3~12 月 = 12 期
    expect(r.periods).toBe(12);
    expect(r.principal + r.interest).toBe(r.payment);
    expect(r.interest).toBeGreaterThan(0);
    // 截至 12/2:12/10 那期尚未繳
    expect(Math.abs(r.payment - r.paymentToDate - loan.monthlyPayment)).toBeLessThanOrEqual(1);
  });

  it('還清之後的年份沒有期數', () => {
    expect(loanPaymentsForYear(loan, 2032, TODAY).periods).toBe(0);
  });
});

describe('annualDebtCost', () => {
  it('只計質押(borrow),不含活儲;合計利息 = 質押 + 信貸', () => {
    const r = annualDebtCost(
      [pledge({ borrowDate: '2025-01-01' }), pledge({ id: 'e1', stakingType: 'earn' })],
      [],
      2026, TODAY,
    );
    expect(r.pledge).toHaveLength(1);
    expect(r.pledgeInterest).toBeCloseTo(25_000);
    expect(r.totalInterest).toBeCloseTo(25_000);
    expect(r.loanPayment).toBe(0);
  });
});

describe('還款後利息仍保留', () => {
  const base = pledge({ borrowDate: '2025-01-01' }); // 100 萬、2.5%

  it('年中還清:利息算到還清日前一天,年底仍保留', () => {
    const closed = closeStaking(base, '2026-07-01');
    expect(isActive(closed)).toBe(false);
    expect(closed.value).toBe(0);
    const r = pledgeInterestForYear(closed, 2026, '2026-12-31');
    expect(r.days).toBe(181); // 1/1 ~ 6/30
    expect(r.interest).toBeCloseTo(1_000_000 * 0.025 * 181 / 365);
    expect(r.repaid).toBe(1_000_000);
    expect(r.principal).toBe(1_000_000);
    // 隔年不再計息
    expect(pledgeInterestForYear(closed, 2027, '2027-06-01').days).toBe(0);
  });

  it('部分還款:還款前用舊本金、還款後用新本金分段計算', () => {
    const r1 = repayStaking(base, '2026-07-01', 400_000);
    expect(r1.value).toBe(600_000);
    const r = pledgeInterestForYear(r1, 2026, '2026-12-31');
    const expected = (1_000_000 * 181 + 600_000 * 184) * 0.025 / 365;
    expect(r.interest).toBeCloseTo(expected);
    expect(r.repaid).toBe(400_000);
  });

  it('還款金額 ≥ 本金視為還清;復原後本金恢復', () => {
    const c = repayStaking(base, '2026-07-01', 2_000_000);
    expect(c.closedDate).toBe('2026-07-01');
    const back = reopenStaking(c);
    expect(back.value).toBe(1_000_000);
    expect(back.closedDate).toBeUndefined();
    expect(back.repayments).toEqual([]);
  });

  it('annualDebtCost 帶入已還清的質押仍列出', () => {
    const r = annualDebtCost([closeStaking(base, '2026-07-01')], [], 2026, '2026-12-31');
    expect(r.pledge).toHaveLength(1);
    expect(r.pledgeInterest).toBeCloseTo(1_000_000 * 0.025 * 181 / 365);
  });

  it('信貸提前還清:還清日後的期數不計,剩餘本金當天一次還清', () => {
    const loan: LoanItem = {
      id: 'l1', name: '信貸', bank: '國泰', principal: 420_000, initialPrincipal: 500_000, interestRate: 3,
      monthlyPayment: 8_985, paymentDay: 10, remainingPeriods: 50, loanType: 'installment', originalPeriods: 60,
      nextPaymentDate: '2026-03-10', closedDate: '2026-06-20',
    };
    const r = loanPaymentsForYear(loan, 2026, '2026-12-31');
    expect(r.periods).toBe(6); // 1~6 月 10 日
    expect(r.payoff).toBeGreaterThan(0);
    expect(r.principal + r.interest).toBe(r.payment);
    // 隔年沒有任何還款
    expect(loanPaymentsForYear(loan, 2027, '2027-12-31').periods).toBe(0);
    expect(loanPaymentsForYear(loan, 2027, '2027-12-31').payoff).toBe(0);
  });
});
