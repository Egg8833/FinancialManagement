import { describe, it, expect } from 'vitest';
import { buildCashflowCsvRows, CASHFLOW_CSV_HEADER } from './cashflowExport';
import { computeMonthCashflow, type CashflowSources } from './cashflowCalc';
import type { AnnualEntry, CashFlowItem } from '../types';

const item = (id: string, name: string, amount: number, customCategory?: string): CashFlowItem =>
  ({ id, name, amount, category: 'x', isRecurring: true, customCategory });
const entry = (month: number, name: string, amount: number, category: AnnualEntry['category']): AnnualEntry =>
  ({ id: `${month}-${name}`, year: 2026, month, name, amount, category });

const src: CashflowSources = {
  monthlyRecords: {
    '2026-02': { income: [item('s2', '薪水', 52000)], expense: [item('r', '房租', 15000, '居住')] },
  },
  template: { income: [item('s', '薪水', 50000)], expense: [item('f', '伙食', 8000, '餐飲')] },
  entries: [
    entry(1, '年終', 100000, 'bonus'),
    entry(2, '日本', 30000, 'travel'),
    { ...entry(1, '去年', 1, 'bonus'), year: 2025 },
  ],
  interestIncome: 120.4,
  borrowInterest: 0,
  loanPayments: 10000,
  premiumsForMonth: key => (key === '2026-02' ? 24000 : 0),
};

describe('buildCashflowCsvRows', () => {
  const rows = buildCashflowCsvRows(src, 2026, 2);
  const monthRows = (key: string) => rows.slice(1).filter(r => r[0] === key);

  it('第一列為表頭', () => {
    expect(rows[0]).toEqual(CASHFLOW_CSV_HEADER);
  });

  it('沒有紀錄的月份用範本;有紀錄的月份用該月紀錄', () => {
    expect(monthRows('2026-01')).toContainEqual(['2026-01', '收入', '固定', '薪水', '', 50000]);
    expect(monthRows('2026-01')).toContainEqual(['2026-01', '支出', '固定', '伙食', '餐飲', 8000]);
    expect(monthRows('2026-02')).toContainEqual(['2026-02', '收入', '固定', '薪水', '', 52000]);
    expect(monthRows('2026-02')).toContainEqual(['2026-02', '支出', '固定', '房租', '居住', 15000]);
  });

  it('一次性項目只出現在當年當月,類別顯示中文名稱', () => {
    expect(monthRows('2026-01')).toContainEqual(['2026-01', '收入', '一次性', '年終', '業績獎金', 100000]);
    expect(monthRows('2026-02')).toContainEqual(['2026-02', '支出', '一次性', '日本', '旅遊', 30000]);
    expect(rows.some(r => r[3] === '去年')).toBe(false);
  });

  it('自動帶入項目:金額為 0 的不列出', () => {
    expect(monthRows('2026-01')).toContainEqual(['2026-01', '支出', '自動帶入', '貸款月付', '', 10000]);
    expect(monthRows('2026-01').some(r => r[3] === '保費')).toBe(false);
    expect(monthRows('2026-02')).toContainEqual(['2026-02', '支出', '自動帶入', '保費', '', 24000]);
    expect(rows.some(r => r[3] === '質押利息')).toBe(false);
  });

  it('每月收入、支出合計與收支頁(computeMonthCashflow)一致', () => {
    for (const key of ['2026-01', '2026-02']) {
      const cf = computeMonthCashflow(src, key);
      const sum = (kind: string) => monthRows(key).filter(r => r[1] === kind).reduce((s, r) => s + Number(r[5]), 0);
      expect(sum('收入')).toBe(cf.income);
      expect(sum('支出')).toBe(cf.expense);
    }
  });

  it('只輸出到 lastMonth', () => {
    expect(rows.some(r => r[0] === '2026-03')).toBe(false);
    expect(buildCashflowCsvRows(src, 2026).filter(r => r[0] === '2026-12').length).toBeGreaterThan(0);
  });
});
