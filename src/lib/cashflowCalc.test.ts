// src/lib/cashflowCalc.test.ts
import { describe, it, expect } from 'vitest';
import { computeMonthCashflow, annualCashflowRow } from './cashflowCalc';
import { oneTimeTotals, resolveMonthRecord } from './cashflowCalc';
import type { CashflowTemplate, MonthRecord } from '../types';

const template: CashflowTemplate = {
  income: [{ id: 'i1', name: '薪資', amount: 80000, category: 'Salary', isRecurring: true }],
  expense: [{ id: 'e1', name: '房租', amount: 20000, category: 'Housing', isRecurring: true }],
};

describe('computeMonthCashflow', () => {
  const src = {
    monthlyRecords: {},
    template,
    entries: [
      { id: 'e1', year: 2026, month: 3, name: '年終', amount: 50000, category: 'bonus' as const },
      { id: 'e2', year: 2026, month: 3, name: '旅遊', amount: 30000, category: 'travel' as const },
    ],
    interestIncome: 1234.6,
    borrowInterest: 500.4,
    loanPayments: 10242,
    premiumsForMonth: (k: string) => (k === '2026-03' ? 24000 : 0),
  };

  it('固定 + 一次性 + 自動帶入(利息、貸款、質押利息、保費)', () => {
    const r = computeMonthCashflow(src, '2026-03');
    expect(r.fixedIncome).toBe(80000);
    expect(r.fixedExpense).toBe(20000);
    expect(r.oneTimeIncome).toBe(50000);
    expect(r.oneTimeExpense).toBe(30000);
    expect(r.interestIncome).toBe(1235);
    expect(r.autoExpense).toBe(10242 + 500 + 24000);
    expect(r.income).toBe(80000 + 50000 + 1235);
    expect(r.expense).toBe(20000 + 30000 + 10242 + 500 + 24000);
    expect(r.net).toBe(r.income - r.expense);
  });

  it('保費只出現在繳費月份;可覆寫當月項目', () => {
    expect(computeMonthCashflow(src, '2026-04').premiums).toBe(0);
    const r = computeMonthCashflow(src, '2026-04', { income: [], expense: [{ id: 'x', name: 'x', amount: 3000, category: 'General', isRecurring: true }] });
    expect(r.fixedIncome).toBe(0);
    expect(r.fixedExpense).toBe(3000);
  });
});

describe('oneTimeTotals', () => {
  it('只加總該月,依類別分收入與支出', () => {
    const r = oneTimeTotals([
      { id: '1', year: 2026, month: 12, name: '年終', amount: 50000, category: 'bonus' },
      { id: '2', year: 2026, month: 12, name: '股利', amount: 4000, category: 'dividend' },
      { id: '3', year: 2026, month: 12, name: '旅遊', amount: 30000, category: 'travel' },
      { id: '4', year: 2026, month: 11, name: '其他', amount: 999, category: 'other_income' },
    ], '2026-12');
    expect(r).toEqual({ income: 54000, expense: 30000 });
  });
});

describe('resolveMonthRecord', () => {
  const rec = (amount: number): MonthRecord => ({
    income: [{ id: `i${amount}`, name: '薪資', amount, category: 'Salary', isRecurring: true }],
    expense: [],
  });

  it('有當月紀錄就用當月', () => {
    const own = rec(1);
    expect(resolveMonthRecord({ '2026-03': own, '2026-02': rec(2) }, '2026-03', template)).toBe(own);
  });

  it('沒有當月紀錄時沿用最近的前月(跨年)', () => {
    const dec = rec(12);
    expect(resolveMonthRecord({ '2025-12': dec, '2025-10': rec(10) }, '2026-02', template)).toBe(dec);
  });

  it('不會沿用未來月份;都沒有時用範本', () => {
    const r = resolveMonthRecord({ '2026-05': rec(5) }, '2026-03', template);
    expect(r).toEqual({ income: template.income, expense: template.expense });
  });

  it('超過 24 個月前的紀錄不沿用', () => {
    const r = resolveMonthRecord({ '2023-01': rec(1) }, '2026-01', template);
    expect(r.income).toBe(template.income);
  });
});

describe('computeAverageMonthlyCashflow', () => {
  it('保費平攤 12 個月、一次性取近 12 個月平均,不受繳費月份影響', async () => {
    const { computeAverageMonthlyCashflow } = await import('./cashflowCalc');
    const src = {
      monthlyRecords: {}, template,
      entries: [
        { id: 'b', year: 2026, month: 2, name: '年終', amount: 120000, category: 'bonus' as const },
        { id: 't', year: 2025, month: 9, name: '旅遊', amount: 60000, category: 'travel' as const },
        { id: 'old', year: 2024, month: 1, name: '太舊', amount: 999999, category: 'travel' as const },
      ],
      interestIncome: 0, borrowInterest: 0, loanPayments: 10000,
      premiumsForMonth: (k: string) => (k === '2026-03' ? 24000 : 0),
      annualPremiums: 24000,
    };
    const march = computeAverageMonthlyCashflow(src, '2026-03');
    const april = computeAverageMonthlyCashflow(src, '2026-04');
    expect(march.income).toBe(80000 + 10000);
    expect(march.expense).toBe(20000 + 10000 + 2000 + 5000);
    expect(april).toEqual(march);
  });
});

describe('annualCashflowRow(年度現金流追蹤的一列)', () => {
  const src = {
    monthlyRecords: {
      '2026-03': {
        income: [{ id: 'a', name: '薪資', amount: 90000, category: 'Salary', isRecurring: true }],
        expense: [{ id: 'b', name: '房租', amount: 25000, category: 'Housing', isRecurring: true }],
      } as MonthRecord,
    },
    template,
    entries: [
      { id: 'd', year: 2026, month: 3, name: '股利', amount: 5000, category: 'dividend' as const },
      { id: 't', year: 2026, month: 3, name: '旅遊', amount: 30000, category: 'travel' as const },
      { id: 'o', year: 2026, month: 3, name: '修車', amount: 8000, category: 'one_time_expense' as const },
    ],
    interestIncome: 1000, borrowInterest: 500, loanPayments: 10000,
  };

  it('與收支頁同一套計算:用當月紀錄,並含利息、貸款、各類一次性支出', () => {
    const r = annualCashflowRow(src, '2026-03');
    expect(r).toMatchObject({ fixedInc: 91000, fixedExp: 35500, dividend: 5000, bonus: 0, otherInc: 0, oneTimeExp: 38000 });
    const cf = computeMonthCashflow(src, '2026-03');
    expect([r.totalInc, r.totalExp, r.net]).toEqual([cf.income, cf.expense, cf.net]);
  });

  it('手動調整的金額優先(包含 0)', () => {
    const r = annualCashflowRow(src, '2026-03', { fixedIncome: 0, fixedExpense: 100 });
    expect(r).toMatchObject({ fixedInc: 0, fixedExp: 100, totalInc: 5000, totalExp: 38100 });
    expect(r.defaultFixedInc).toBe(91000);
    expect(r.defaultFixedExp).toBe(35500);
  });
});
