import type { LoanItem } from '../types';

/** 逐月攤還,加總剩餘期間要付的利息 */
function remainingInterest(principal: number, annualRatePct: number, periods: number, payment: number): number {
  const monthlyRate = annualRatePct / 100 / 12;
  let balance = principal;
  let total = 0;
  for (let i = 0; i < periods; i++) {
    const interest = Math.round(balance * monthlyRate);
    total += interest;
    balance = Math.max(0, balance - (payment - interest));
  }
  return total;
}

function monthlyPaymentFor(principal: number, annualRatePct: number, periods: number): number {
  const r = annualRatePct / 100 / 12;
  const growth = Math.pow(1 + r, periods);
  return Math.round(principal * r * growth / (growth - 1));
}

export type RefinanceEstimate = {
  currentInterest: number;
  newPayment: number;
  newInterest: number;
  monthlySaving: number;
  interestSaving: number;
  /** 利息節省扣掉一次性費用 */
  netSaving: number;
  /** 每月省下的錢幾個月能抵掉費用;每月沒有變少時為 null */
  breakEvenMonths: number | null;
};

/** 以相同剩餘期數換成新利率的試算;fees 為轉貸的一次性費用(違約金、開辦費、設定費等)。利率無效時回 null */
export function estimateRefinance(
  loan: Pick<LoanItem, 'principal' | 'interestRate' | 'remainingPeriods' | 'monthlyPayment'>, newRatePct: number, fees = 0,
): RefinanceEstimate | null {
  if (!(newRatePct > 0 && newRatePct < 100)) return null;
  const cost = Math.max(0, fees);
  const currentInterest = remainingInterest(loan.principal, loan.interestRate, loan.remainingPeriods, loan.monthlyPayment);
  const newPayment = monthlyPaymentFor(loan.principal, newRatePct, loan.remainingPeriods);
  const newInterest = remainingInterest(loan.principal, newRatePct, loan.remainingPeriods, newPayment);
  const monthlySaving = loan.monthlyPayment - newPayment;
  const interestSaving = currentInterest - newInterest;
  return {
    currentInterest, newPayment, newInterest, monthlySaving, interestSaving,
    netSaving: interestSaving - cost,
    breakEvenMonths: monthlySaving > 0 ? Math.ceil(cost / monthlySaving) : null,
  };
}
