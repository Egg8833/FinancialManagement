import type { LoanItem, StakingItem } from '../types';
import { addMonthsToDateStr } from './dateUtils';
import { generateSchedule } from './loanUtils';

/**
 * 年度借款成本(推算):
 *  - 質押借款利息 = 本金 × 年利率 × 當年借款天數 / 365
 *    借款期間 = [借款日, 最後償還日];沒填借款日視為今年初以前就借了,沒填償還日視為持續借款
 *  - 信貸 = 攤還表中落在該年度的期數加總(總還款、利息、本金)
 *    期數日期以「下次繳款日」回推/往後推;沒填時以下個月同日當作下一期
 * 系統只存目前狀態(已還清刪除的借款沒有紀錄),往年數字僅供參考。
 */

export type PledgeInterestRow = {
  id: string;
  name: string;
  platform: string;
  principal: number;
  rate: number;
  /** 當年借款天數 */
  days: number;
  interest: number;
  /** 截至今天(僅當年度有意義) */
  interestToDate: number;
};

export type LoanYearRow = {
  id: string;
  name: string;
  bank: string;
  periods: number;
  payment: number;
  interest: number;
  principal: number;
  paymentToDate: number;
  interestToDate: number;
};

export type AnnualDebtCost = {
  year: number;
  pledge: PledgeInterestRow[];
  pledgeInterest: number;
  pledgeInterestToDate: number;
  loans: LoanYearRow[];
  loanPayment: number;
  loanInterest: number;
  loanPrincipal: number;
  loanPaymentToDate: number;
  loanInterestToDate: number;
  /** 質押利息 + 信貸利息 */
  totalInterest: number;
};

const DAY = 86_400_000;
const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;
const daysInclusive = (from: string, to: string) => Math.max(0, dayNum(to) - dayNum(from) + 1);
const maxStr = (a: string, b: string) => (a > b ? a : b);
const minStr = (a: string, b: string) => (a < b ? a : b);

export function pledgeInterestForYear(item: StakingItem, year: number, today: string): PledgeInterestRow {
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31`;
  const thisYearStart = `${today.slice(0, 4)}-01-01`;
  // 沒填借款日:無法得知何時開始,保守視為今年初才開始(往年不計)
  const from = maxStr(yStart, item.borrowDate || thisYearStart);
  const to = minStr(yEnd, item.repayDate || yEnd);
  const days = from <= to ? daysInclusive(from, to) : 0;
  const daily = item.value * (item.apy / 100) / 365;
  const toDateEnd = minStr(to, today);
  const daysToDate = from <= toDateEnd ? daysInclusive(from, toDateEnd) : 0;
  return {
    id: item.id, name: item.name, platform: item.protocol,
    principal: item.value, rate: item.apy, days,
    interest: daily * days,
    interestToDate: daily * daysToDate,
  };
}

/** 攤還表每一期的日期(YYYY-MM-DD) */
function scheduleDates(loan: LoanItem, count: number, today: string): string[] {
  const paidCount = loan.originalPeriods - loan.remainingPeriods;
  const next = loan.nextPaymentDate?.slice(0, 10)
    || addMonthsToDateStr(`${today.slice(0, 8)}${String(Math.min(Math.max(loan.paymentDay || 1, 1), 28)).padStart(2, '0')}`, 1);
  return Array.from({ length: count }, (_, i) => addMonthsToDateStr(next, i - paidCount));
}

export function loanPaymentsForYear(loan: LoanItem, year: number, today: string): LoanYearRow {
  const rows = generateSchedule(loan);
  const dates = scheduleDates(loan, rows.length, today);
  const row: LoanYearRow = {
    id: loan.id, name: loan.name, bank: loan.bank,
    periods: 0, payment: 0, interest: 0, principal: 0, paymentToDate: 0, interestToDate: 0,
  };
  rows.forEach((r, i) => {
    if (!dates[i].startsWith(`${year}-`)) return;
    row.periods += 1;
    row.payment += r.payment;
    row.interest += r.interest;
    row.principal += r.principal;
    if (dates[i] <= today) {
      row.paymentToDate += r.payment;
      row.interestToDate += r.interest;
    }
  });
  return row;
}

export function annualDebtCost(
  stakingItems: StakingItem[], loans: LoanItem[], year: number, today: string,
): AnnualDebtCost {
  const pledge = stakingItems
    .filter(s => (s.stakingType ?? 'borrow') === 'borrow' && s.value > 0)
    .map(s => pledgeInterestForYear(s, year, today))
    .filter(r => r.days > 0);
  const loanRows = loans.map(l => loanPaymentsForYear(l, year, today)).filter(r => r.periods > 0);
  const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
  const pledgeInterest = sum(pledge, r => r.interest);
  const loanInterest = sum(loanRows, r => r.interest);
  return {
    year,
    pledge,
    pledgeInterest,
    pledgeInterestToDate: sum(pledge, r => r.interestToDate),
    loans: loanRows,
    loanPayment: sum(loanRows, r => r.payment),
    loanInterest,
    loanPrincipal: sum(loanRows, r => r.principal),
    loanPaymentToDate: sum(loanRows, r => r.paymentToDate),
    loanInterestToDate: sum(loanRows, r => r.interestToDate),
    totalInterest: pledgeInterest + loanInterest,
  };
}
