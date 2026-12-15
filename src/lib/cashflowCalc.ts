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

/** 算某個月收支需要的資料(收支頁、首頁、健康分數、年度回顧、伺服器報表共用) */
export interface CashflowSources {
  monthlyRecords: Record<string, MonthRecord>;
  template: CashflowTemplate;
  /** 一次性收支(含股票頁自動算出的股利收入) */
  entries: AnnualEntry[];
  /** 每月存款利息(資產年利率) */
  interestIncome: number;
  /** 每月質押借款利息 */
  borrowInterest: number;
  /** 每月貸款月付合計 */
  loanPayments: number;
  /** 某月(YYYY-MM)要繳的保費;省略視為 0 */
  premiumsForMonth?: (monthKey: string) => number;
  /** 繳費中保單的年繳保費合計(平均每月收支用);省略視為 0 */
  annualPremiums?: number;
}

export interface MonthCashflow {
  /** 該月採用的固定收支項目(沒有紀錄時沿用前月或範本) */
  record: MonthRecord;
  /** 每月固定收入、支出(使用者登錄的項目) */
  fixedIncome: number;
  fixedExpense: number;
  /** 本月一次性收入(含股利)、支出 */
  oneTimeIncome: number;
  oneTimeExpense: number;
  /** 自動帶入:存款利息(收入)、貸款月付、質押利息、保費(支出) */
  interestIncome: number;
  loanPayments: number;
  borrowInterest: number;
  premiums: number;
  /** 自動帶入的支出合計 */
  autoExpense: number;
  income: number;
  expense: number;
  net: number;
}

const sumAmount = (items: { amount: number }[]) => items.reduce((s, i) => s + i.amount, 0);

/**
 * 某個月(YYYY-MM)的完整收支。全站只用這一個函式計算,各頁數字才會一致。
 * record 可覆寫(收支頁顯示中的月份),省略時依 resolveMonthRecord 決定。
 */
export function computeMonthCashflow(src: CashflowSources, monthKey: string, record?: MonthRecord): MonthCashflow {
  const rec = record ?? resolveMonthRecord(src.monthlyRecords, monthKey, src.template);
  const oneTime = oneTimeTotals(src.entries, monthKey);
  const interestIncome = Math.round(src.interestIncome);
  const borrowInterest = Math.round(src.borrowInterest);
  const loanPayments = src.loanPayments;
  const premiums = src.premiumsForMonth?.(monthKey) ?? 0;
  const fixedIncome = sumAmount(rec.income);
  const fixedExpense = sumAmount(rec.expense);
  const autoExpense = loanPayments + borrowInterest + premiums;
  const income = fixedIncome + oneTime.income + interestIncome;
  const expense = fixedExpense + oneTime.expense + autoExpense;
  return {
    record: rec, fixedIncome, fixedExpense,
    oneTimeIncome: oneTime.income, oneTimeExpense: oneTime.expense,
    interestIncome, loanPayments, borrowInterest, premiums, autoExpense,
    income, expense, net: income - expense,
  };
}

/** 平均每月收支(長期體質,不受單月繳保費或年終影響) */
export interface AverageMonthlyCashflow {
  income: number;
  expense: number;
  net: number;
}

/**
 * 平均每月收支:健康分數、FIRE、目標試算等「長期每月能存多少」的地方使用。
 * = 該月固定收支 + 存款利息 + 貸款月付 + 質押利息 + 年繳保費 ÷ 12
 *   + 最近 12 個月一次性收支(含股利、年終、旅遊)的月平均。
 * 收支頁、首頁本月摘要仍顯示當月實際數字(computeMonthCashflow)。
 */
export function computeAverageMonthlyCashflow(src: CashflowSources, monthKey: string): AverageMonthlyCashflow {
  const cf = computeMonthCashflow(src, monthKey);
  let oneTimeIncome = 0;
  let oneTimeExpense = 0;
  for (let i = 0; i < 12; i++) {
    const t = oneTimeTotals(src.entries, prevMonthKey(monthKey, i));
    oneTimeIncome += t.income;
    oneTimeExpense += t.expense;
  }
  const premiums = (src.annualPremiums ?? 0) / 12;
  const income = Math.round(cf.fixedIncome + cf.interestIncome + oneTimeIncome / 12);
  const expense = Math.round(cf.fixedExpense + cf.loanPayments + cf.borrowInterest + premiums + oneTimeExpense / 12);
  return { income, expense, net: income - expense };
}

/** 年度現金流追蹤的一列(某年某月) */
export interface AnnualCashflowRow {
  /** 未手動調整時的固定收支 */
  defaultFixedInc: number;
  defaultFixedExp: number;
  fixedInc: number;
  fixedExp: number;
  dividend: number;
  bonus: number;
  otherInc: number;
  oneTimeExp: number;
  totalInc: number;
  totalExp: number;
  net: number;
}

/**
 * 年度追蹤表的某個月:與收支頁同一套計算。固定收入含存款利息,固定支出含貸款、質押利息與保費;
 * override 為使用者對該月的手動調整,優先於自動計算。
 */
export function annualCashflowRow(
  src: CashflowSources,
  monthKey: string,
  override: { fixedIncome?: number; fixedExpense?: number } = {},
): AnnualCashflowRow {
  const cf = computeMonthCashflow(src, monthKey);
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  const totalOf = (cat: AnnualEntryCategory) =>
    sumAmount(src.entries.filter(e => e.year === year && e.month === month && e.category === cat));
  const defaultFixedInc = cf.fixedIncome + cf.interestIncome;
  const defaultFixedExp = cf.fixedExpense + cf.autoExpense;
  const fixedInc = override.fixedIncome ?? defaultFixedInc;
  const fixedExp = override.fixedExpense ?? defaultFixedExp;
  const totalInc = fixedInc + cf.oneTimeIncome;
  const totalExp = fixedExp + cf.oneTimeExpense;
  return {
    defaultFixedInc, defaultFixedExp, fixedInc, fixedExp,
    dividend: totalOf('dividend'), bonus: totalOf('bonus'), otherInc: totalOf('other_income'),
    oneTimeExp: cf.oneTimeExpense, totalInc, totalExp, net: totalInc - totalExp,
  };
}
