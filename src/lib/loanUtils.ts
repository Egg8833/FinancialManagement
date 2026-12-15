import type { LoanItem } from '../types';
import { addMonthsToDateStr, localDateStr } from './dateUtils';

export type ScheduleRow = {
  period: number;
  date: string;
  payment: number;
  principal: number;
  interest: number;
  beginningBalance: number;
  endingBalance: number;
  isPaid: boolean;
};

/**
 * 繳款日往後(前)幾個月,月底自動夾到該月最後一天。
 * 每月 31 號繳款的人,2/28 的下一期要回到 3/31,所以日期與 paymentDay 相符時以 paymentDay 為準。
 */
function shiftPaymentDate(date: string, months: number, paymentDay?: number): string {
  const day = date.slice(0, 10);
  if (paymentDay && paymentDay >= 1 && paymentDay <= 31) {
    // 以同月 31 號為起點夾到月底,得知該月最後一天
    const lastDay = Number(addMonthsToDateStr(`${day.slice(0, 8)}31`, 0).slice(8));
    if (Number(day.slice(8)) === Math.min(paymentDay, lastDay)) {
      return addMonthsToDateStr(`${day.slice(0, 8)}${String(paymentDay).padStart(2, '0')}`, months);
    }
  }
  return addMonthsToDateStr(day, months);
}

/** 記錄繳了一期:扣掉還本金、期數減一、下次繳款日往後一個月 */
export function recordPayment(loan: LoanItem): LoanItem {
  if (loan.loanType !== 'installment' || loan.remainingPeriods <= 0) return loan;
  const interest = Math.round(loan.principal * loan.interestRate / 100 / 12);
  return {
    ...loan,
    principal: Math.max(0, Math.round(loan.principal - (loan.monthlyPayment - interest))),
    remainingPeriods: loan.remainingPeriods - 1,
    nextPaymentDate: loan.nextPaymentDate ? shiftPaymentDate(loan.nextPaymentDate, 1, loan.paymentDay) : undefined,
  };
}

export function calcEndDate(nextPaymentDate: string | undefined, remainingPeriods: number): string {
  if (remainingPeriods <= 0) return '已到期';
  const end = addMonthsToDateStr(nextPaymentDate?.slice(0, 10) || localDateStr(), remainingPeriods - 1);
  return end.split('-').map(Number).join('/');
}

/**
 * 初始貸款金額。「初始貸款金額」是選填,沒填時由目前餘額、月付與已還期數反推,並標示為估計值
 * (寬限期、利率調整過的貸款會有落差)。不可拿目前餘額充當,否則會變成「還了 60 期、本金一毛沒少」。
 */
export function originalLoanAmount(
  loan: Pick<LoanItem, 'principal' | 'initialPrincipal' | 'interestRate' | 'monthlyPayment' | 'originalPeriods' | 'remainingPeriods'>,
): { amount: number; estimated: boolean } {
  if (loan.initialPrincipal) return { amount: loan.initialPrincipal, estimated: false };
  const paidCount = Math.max(0, loan.originalPeriods - loan.remainingPeriods);
  if (paidCount === 0) return { amount: loan.principal, estimated: false };
  const monthlyRate = loan.interestRate / 100 / 12;
  let balance = loan.principal;
  for (let i = 0; i < paidCount; i++) balance = (balance + loan.monthlyPayment) / (1 + monthlyRate);
  // 月付不夠付利息時,越往前推餘額反而越小,不合理
  return { amount: Math.max(loan.principal, Math.round(balance)), estimated: true };
}

export function generateSchedule(loan: LoanItem): ScheduleRow[] {
  const paidCount = loan.originalPeriods - loan.remainingPeriods;
  const rows: ScheduleRow[] = [];
  let currentBalance = originalLoanAmount(loan).amount;

  for (let i = 0; i < loan.originalPeriods; i++) {
    const dateStr = loan.nextPaymentDate
      ? shiftPaymentDate(loan.nextPaymentDate, i - paidCount, loan.paymentDay).replaceAll('-', '/')
      : '—';
    const beginningBalance = currentBalance;
    const interest = Math.round(beginningBalance * loan.interestRate / 100 / 12);
    let principal = loan.monthlyPayment - interest;
    if (beginningBalance < principal || i === loan.originalPeriods - 1) {
      principal = beginningBalance;
    }
    currentBalance = Math.max(0, beginningBalance - principal);
    if (i === paidCount - 1) currentBalance = loan.principal;
    rows.push({
      period: i + 1,
      date: dateStr,
      payment: principal + interest,
      principal,
      interest,
      beginningBalance,
      endingBalance: currentBalance,
      isPaid: i < paidCount,
    });
    if (currentBalance <= 0 && i >= paidCount) break;
  }
  return rows;
}

/** 繳款日到了沒(含當天)。以日期字串比較:轉成 Date 會變成 UTC 午夜,台灣早上 8 點前判斷不到當天 */
export function isPaymentDue(nextPaymentDate: string | undefined, today: string = localDateStr()): boolean {
  return !!nextPaymentDate && nextPaymentDate.slice(0, 10) <= today;
}

/**
 * 每月還款中「還本金」的部分(月付 − 當月利息)。
 * 本金是把負債變少、等同存錢,健康分數的儲蓄率會把它算回儲蓄;收支頁仍以實際付出的現金計。
 */
export function monthlyPrincipalRepayment(
  loans: Pick<LoanItem, 'principal' | 'interestRate' | 'monthlyPayment' | 'closedDate'>[],
): number {
  return Math.round(loans.reduce((sum, l) => {
    if (l.closedDate || !(l.principal > 0)) return sum;
    const interest = l.principal * l.interestRate / 100 / 12;
    return sum + Math.min(l.principal, Math.max(0, l.monthlyPayment - interest));
  }, 0));
}

/** 每月貸款月付合計:剩餘本金為 0 的(已還完、只是還沒按「已還清」)不計,與收支頁自動列一致 */
export function totalMonthlyLoanPayments(loans: Pick<LoanItem, 'principal' | 'monthlyPayment' | 'closedDate'>[]): number {
  return loans.reduce((s, l) => (l.closedDate || !(l.principal > 0) ? s : s + l.monthlyPayment), 0);
}
