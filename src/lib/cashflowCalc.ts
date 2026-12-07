// src/lib/cashflowCalc.ts
import type { AnnualEntry, AnnualEntryCategory, CashflowTemplate, MonthRecord } from '../types';

/** 往前找沿用來源的最大月數 */
const CARRY_FORWARD_MONTHS = 24;

function prevMonthKey(key: string, back: number): string {
  const d = new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1 - back, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * 某月(YYYY-MM)實際採用的收支項目:有紀錄就用紀錄;沒有就沿用最近一個有紀錄的前月,
 * 再沒有才用範本。首頁、收支頁、報表、年度回顧共用,讓尚未建立紀錄的月份各處數字一致。
 */
export function resolveMonthRecord(
  records: Record<string, MonthRecord>,
  key: string,
  template: CashflowTemplate,
): MonthRecord {
  const own = records[key];
  if (own) return own;
  for (let i = 1; i <= CARRY_FORWARD_MONTHS; i++) {
    const rec = records[prevMonthKey(key, i)];
    if (rec) return rec;
  }
  return { income: template.income, expense: template.expense };
}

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
