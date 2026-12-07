import type { LoanItem, StakingItem } from '../types';
import { addMonthsToDateStr } from './dateUtils';
import { generateSchedule } from './loanUtils';
import { principalOn } from './debtRepayment';
import { isBorrow } from './stakingType';

/**
 * 年度借款成本(推算):
 *  - 質押借款利息 = Σ 每日本金 × 年利率 / 365(部分還款後本金變少,分段計算)
 *    借款期間 = [借款日, 還清日前一天];未還清時算到預計償還日,都沒填視為持續借款;
 *    沒填借款日視為今年初才開始
 *  - 信貸 = 攤還表中落在該年度的期數加總(總還款、利息、本金);提前還清時,
 *    還清日之後的期數不計,剩餘本金計為當天一次還清
 *    期數日期以「下次繳款日」回推/往後推;沒填時以下個月同日當作下一期
 * 系統只存目前狀態(已還清刪除的借款沒有紀錄),往年數字僅供參考。
 */

export type PledgeInterestRow = {
  id: string;
  name: string;
  platform: string;
  /** 當年度期初本金 */
  principal: number;
  rate: number;
  /** 當年借款天數 */
  days: number;
  /** 當年度還款(部分還款 + 還清) */
  repaid: number;
  closedDate?: string;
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
  /** 提前還清時一次清償的本金(已含在 payment、principal) */
  payoff: number;
  closedDate?: string;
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
const prevDay = (d: string) => new Date((dayNum(d) - 1) * DAY).toISOString().slice(0, 10);

/** [from, to] 每日本金 × 日利率加總;還款日當天起本金減少 */
function interestBetween(item: StakingItem, from: string, to: string): number {
  if (from > to) return 0;
  const daily = (item.apy / 100) / 365;
  const breaks = [...new Set((item.repayments ?? []).map(r => r.date))]
    .filter(d => d > from && d <= to)
    .sort();
  let total = 0;
  let segStart = from;
  for (const b of [...breaks, null]) {
    const segEnd = b ? prevDay(b) : to;
    total += principalOn(item, segStart) * daily * daysInclusive(segStart, segEnd);
    if (b) segStart = b;
  }
  return total;
}

export function pledgeInterestForYear(item: StakingItem, year: number, today: string): PledgeInterestRow {
  const yStart = `${year}-01-01`;
  const yEnd = `${year}-12-31`;
  const thisYearStart = `${today.slice(0, 4)}-01-01`;
  // 沒填借款日:無法得知何時開始,保守視為今年初才開始(往年不計)
  const from = maxStr(yStart, item.borrowDate || thisYearStart);
  // 已還清:算到還清日前一天;未還清:算到預計償還日(沒填就整年)
  const end = item.closedDate ? prevDay(item.closedDate) : (item.repayDate || yEnd);
  const to = minStr(yEnd, end);
  const days = from <= to ? daysInclusive(from, to) : 0;
  const repaid = (item.repayments ?? [])
    .filter(r => r.date.startsWith(`${year}-`))
    .reduce((sum, r) => sum + r.amount, 0);
  return {
    id: item.id, name: item.name, platform: item.protocol,
    principal: days > 0 ? principalOn(item, from) : 0, rate: item.apy, days, repaid,
    closedDate: item.closedDate,
    interest: interestBetween(item, from, to),
    interestToDate: interestBetween(item, from, minStr(to, today)),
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
    payoff: 0, closedDate: loan.closedDate,
  };
  const closed = loan.closedDate;
  rows.forEach((r, i) => {
    if (closed && dates[i] >= closed) return;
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
  // 提前還清:還清日當天把剩餘本金一次還掉
  if (closed && closed.startsWith(`${year}-`)) {
    const idx = rows.findIndex((_, i) => dates[i] >= closed);
    const payoff = idx >= 0 ? rows[idx].beginningBalance : 0;
    if (payoff > 0) {
      row.payoff = payoff;
      row.payment += payoff;
      row.principal += payoff;
      if (closed <= today) row.paymentToDate += payoff;
    }
  }
  return row;
}

export function annualDebtCost(
  stakingItems: StakingItem[], loans: LoanItem[], year: number, today: string,
): AnnualDebtCost {
  const pledge = stakingItems
    .filter(s => isBorrow(s) && (s.value > 0 || !!s.closedDate))
    .map(s => pledgeInterestForYear(s, year, today))
    .filter(r => r.days > 0 || r.repaid > 0);
  const loanRows = loans.map(l => loanPaymentsForYear(l, year, today)).filter(r => r.periods > 0 || r.payoff > 0);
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
