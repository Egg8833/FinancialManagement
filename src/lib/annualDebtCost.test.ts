import { describe, it, expect } from 'vitest';
import type { LoanItem, StakingItem } from '../types';
import { annualDebtCost, loanPaymentsForYear, pledgeInterestForYear } from './annualDebtCost';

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
