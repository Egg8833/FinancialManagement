// src/lib/cashflowCalc.ts
import type { AnnualEntry, AnnualEntryCategory, CashflowTemplate, MonthRecord } from '../types';

export function computeMonthlyIncome(
  monthRecord: MonthRecord | undefined,
  cashflowTemplate: CashflowTemplate,
  stakingEarnIncome: number,
): number {
  const items = monthRecord?.income ?? cashflowTemplate.income;
  return items.reduce((sum, item) => sum + item.amount, 0) + Math.round(stakingEarnIncome);
}

export function computeMonthlyExpense(
  monthRecord: MonthRecord | undefined,
  cashflowTemplate: CashflowTemplate,
  stakingBorrowInterest: number,
  totalLoanMonthlyPayments: number,
): number {
  const items = monthRecord?.expense ?? cashflowTemplate.expense;
  return items.reduce((sum, item) => sum + item.amount, 0)
    + Math.round(stakingBorrowInterest)
    + totalLoanMonthlyPayments;
}

/** 一次性項目中屬於「收入」的類別,其餘為支出 */
export const ONE_TIME_INCOME_CATEGORIES: ReadonlySet<AnnualEntryCategory> = new Set<AnnualEntryCategory>(['other_income', 'bonus', 'dividend']);

/** 某個月(YYYY-MM)的一次性收入、支出合計 */
export function oneTimeTotals(entries: AnnualEntry[], monthKey: string): { income: number; expense: number } {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.year !== year || e.month !== month) continue;
    if (ONE_TIME_INCOME_CATEGORIES.has(e.category)) income += e.amount;
    else expense += e.amount;
  }
  return { income, expense };
}
