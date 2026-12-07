import { describe, it, expect } from 'vitest';
import type { AssetCategory, StakingItem } from '../types';
import { dashboardAlerts, liquidAssetsOf } from './dashboardAlerts';
import { MASK } from './moneyFormat';

const staking = (name: string, apy: number, stakingType: StakingItem['stakingType'] = 'borrow'): StakingItem =>
  ({ id: name, name, protocol: 'x', amount: 1, value: 1, apy, stakingType });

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
  const ok = { monthlyNetCashFlow: 1, runwayMonths: 6, stakingItems: [], showValues: true };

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

  it('現金彈藥不足 3 個月', () => {
    const [a] = dashboardAlerts({ ...ok, runwayMonths: 2.46 });
    expect(a).toMatchObject({ href: '/cashflow', cta: '查看現金流' });
    expect(a.message).toContain('2.5 個月');
    expect(dashboardAlerts({ ...ok, runwayMonths: 3 })).toEqual([]);
  });

  it('只提醒利率超過 10% 的借款(存入收益不算)', () => {
    const alerts = dashboardAlerts({ ...ok, stakingItems: [staking('高利', 12), staking('低利', 3), staking('收益', 20, 'earn')] });
    expect(alerts.map(a => a.message)).toEqual(['「高利」借貸年利率 12%，注意資金成本']);
  });
});
