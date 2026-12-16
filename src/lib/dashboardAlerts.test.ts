import { describe, it, expect } from 'vitest';
import type { AssetCategory, PledgeItem } from '../types';
import { dashboardAlerts, liquidAssetsOf } from './dashboardAlerts';
import { MASK } from './moneyFormat';

const pledge = (name: string, apy: number): PledgeItem =>
  ({ id: name, name, protocol: 'x', amount: 1, value: 1, apy });

describe('liquidAssetsOf', () => {
  it('只加總流動資金類別', () => {
    const assets = [
      { id: 'liquid', items: [{ amount: 100 }, { amount: 50 }] },
      { id: 'investment', items: [{ amount: 999 }] },
    ] as unknown as AssetCategory[];
    expect(liquidAssetsOf(assets)).toBe(150);
    expect(liquidAssetsOf([])).toBe(0);
  });
});

describe('dashboardAlerts', () => {
  const ok = { monthlyNetCashFlow: 1, runwayMonths: 6, pledgeItems: [], showValues: true };

  it('一切正常時沒有警示', () => {
    expect(dashboardAlerts(ok)).toEqual([]);
    expect(dashboardAlerts({ ...ok, runwayMonths: null })).toEqual([]);
  });

  it('現金流為負:顯示金額,隱藏時遮罩', () => {
    expect(dashboardAlerts({ ...ok, monthlyNetCashFlow: -5000 })[0].message).toContain('−NT$5,000');
    const hidden = dashboardAlerts({ ...ok, monthlyNetCashFlow: -5000, showValues: false })[0].message;
    expect(hidden).toContain(MASK);
    expect(hidden).not.toContain('5,000');
  });

  it('緊急預備金不足 3 個月', () => {
    const [a] = dashboardAlerts({ ...ok, runwayMonths: 2.46 });
    expect(a).toMatchObject({ href: '/cashflow', cta: '查看現金流' });
    expect(a.message).toContain('2.5 個月');
    expect(dashboardAlerts({ ...ok, runwayMonths: 3 })).toEqual([]);
  });

  it('只提醒利率超過 10% 的借款', () => {
    const alerts = dashboardAlerts({ ...ok, pledgeItems: [pledge('高利', 12), pledge('低利', 3)] });
    expect(alerts.map(a => a.message)).toEqual(['「高利」借貸年利率 12%，注意資金成本']);
  });

  it('類別預算:超支為 warn 並顯示金額,快用完為 info;連到收支的類別分析', () => {
    const alerts = dashboardAlerts({
      ...ok,
      budgetUsage: [
        { category: '餐飲', spent: 5500, budget: 5000, ratio: 1.1 },
        { category: '娛樂', spent: 925, budget: 1000, ratio: 0.925 },
      ],
    });
    expect(alerts[0]).toMatchObject({ level: 'warn', href: '/cashflow#category', cta: '查看預算' });
    expect(alerts[0].message).toBe('「餐飲」本月支出已超出預算（NT$5,500 / NT$5,000）');
    expect(alerts[1]).toMatchObject({ level: 'info', message: '「娛樂」本月已用掉預算的 92%' });
  });

  it('類別預算超支:隱藏金額時不顯示數字', () => {
    const [a] = dashboardAlerts({
      ...ok, showValues: false,
      budgetUsage: [{ category: '餐飲', spent: 5500, budget: 5000, ratio: 1.1 }],
    });
    expect(a.message).toBe('「餐飲」本月支出已超出預算');
  });
});

describe('dashboardAlerts:信用卡繳款', () => {
  const ok = { monthlyNetCashFlow: 1, runwayMonths: 6, pledgeItems: [], showValues: true };
  const card = (daysLeft: number, autopay = false) =>
    ({ key: 'k', name: '國泰 CUBE 卡', dueDate: '2026-12-20', daysLeft, amount: 5000, autopay });

  it('快到期:提示剩幾天、截止日與金額,連到負債頁信用卡區', () => {
    const [a] = dashboardAlerts({ ...ok, cardReminders: [card(3)] });
    expect(a).toMatchObject({ level: 'info', href: '/debt#section-card', cta: '繳完按已繳' });
    expect(a.message).toBe('「國泰 CUBE 卡」卡費 NT$5,000，3 天後（12/20）截止');
  });

  it('今天截止或逾期:警示', () => {
    expect(dashboardAlerts({ ...ok, cardReminders: [card(0)] })[0]).toMatchObject({ level: 'warn' });
    expect(dashboardAlerts({ ...ok, cardReminders: [card(-2)] })[0].message).toContain('已逾期 2 天（12/20 截止）');
  });

  it('自動扣繳:只提醒確認餘額,不用警示', () => {
    const [a] = dashboardAlerts({ ...ok, cardReminders: [card(0, true)] });
    expect(a.level).toBe('info');
    expect(a.message).toContain('會自動扣繳，記得確認帳戶餘額');
  });

  it('隱藏金額時不顯示金額', () => {
    expect(dashboardAlerts({ ...ok, showValues: false, cardReminders: [card(1)] })[0].message)
      .toBe('「國泰 CUBE 卡」卡費 1 天後（12/20）截止');
  });
});
