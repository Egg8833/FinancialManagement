import { describe, it, expect } from 'vitest';
import { budgetAlerts } from './categoryBudget';
import type { CashFlowItem } from '../types';

const item = (id: string, amount: number, customCategory?: string) =>
  ({ id, name: id, amount, customCategory }) as CashFlowItem;

describe('budgetAlerts', () => {
  it('同類別支出加總後與預算比較,只回傳達門檻者', () => {
    const expense = [item('a', 3000, '餐飲'), item('b', 2500, '餐飲'), item('c', 1000, '交通'), item('d', 900, '娛樂')];
    const r = budgetAlerts(expense, { 餐飲: 5000, 交通: 2000, 娛樂: 1000 });
    expect(r.map(x => x.category)).toEqual(['餐飲', '娛樂']);
    expect(r[0]).toMatchObject({ spent: 5500, budget: 5000, ratio: 1.1 });
    expect(r[1].ratio).toBeCloseTo(0.9);
  });

  it('依比例由高到低排序', () => {
    const expense = [item('a', 950, 'A'), item('b', 2000, 'B')];
    expect(budgetAlerts(expense, { A: 1000, B: 1000 }).map(x => x.category)).toEqual(['B', 'A']);
  });

  it('預算為 0 或未設定、未分類支出:不提醒', () => {
    const expense = [item('a', 9999, '餐飲'), item('b', 9999)];
    expect(budgetAlerts(expense, { 餐飲: 0 })).toEqual([]);
    expect(budgetAlerts(expense, {})).toEqual([]);
  });

  it('有預算但本月沒有該類支出:不提醒', () => {
    expect(budgetAlerts([], { 餐飲: 5000 })).toEqual([]);
  });
});
