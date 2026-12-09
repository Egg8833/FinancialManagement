import type { AnnualEntryCategory } from '../types';
import { INCOME_ENTRY_CATS, EXPENSE_ENTRY_CATS } from '../components/cashflow/entryCategories';
import { computeMonthCashflow, ONE_TIME_INCOME_CATEGORIES, type CashflowSources } from './cashflowCalc';

const ENTRY_LABEL = new Map<AnnualEntryCategory, string>(
  [...INCOME_ENTRY_CATS, ...EXPENSE_ENTRY_CATS].map(c => [c.key, c.label]),
);

export const CASHFLOW_CSV_HEADER = ['月份', '收支', '性質', '項目', '類別', '金額'];

/**
 * 某年度 1 月到 lastMonth 月的收支明細(CSV 列,含表頭)。
 * 每月的數字與收支頁同一個函式(computeMonthCashflow)計算:固定項目、一次性項目(含股利),
 * 以及自動帶入的存款利息、貸款月付、質押利息、保費。
 */
export function buildCashflowCsvRows(src: CashflowSources, year: number, lastMonth = 12): (string | number)[][] {
  const rows: (string | number)[][] = [CASHFLOW_CSV_HEADER];
  for (let m = 1; m <= lastMonth; m++) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const cf = computeMonthCashflow(src, key);
    for (const i of cf.record.income) rows.push([key, '收入', '固定', i.name, i.customCategory ?? '', i.amount]);
    for (const i of cf.record.expense) rows.push([key, '支出', '固定', i.name, i.customCategory ?? '', i.amount]);
    for (const e of src.entries) {
      if (e.year !== year || e.month !== m) continue;
      const kind = ONE_TIME_INCOME_CATEGORIES.has(e.category) ? '收入' : '支出';
      rows.push([key, kind, '一次性', e.name, ENTRY_LABEL.get(e.category) ?? '', e.amount]);
    }
    const auto: [string, string, number][] = [
      ['收入', '存款利息', cf.interestIncome],
      ['支出', '貸款月付', cf.loanPayments],
      ['支出', '質押利息', cf.borrowInterest],
      ['支出', '保費', cf.premiums],
    ];
    for (const [kind, name, amount] of auto) {
      if (amount > 0) rows.push([key, kind, '自動帶入', name, '', Math.round(amount)]);
    }
  }
  return rows;
}
