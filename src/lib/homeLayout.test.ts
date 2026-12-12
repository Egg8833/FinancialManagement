import { describe, expect, it } from 'vitest';
import { homeLayout, type HomeLayoutInput } from './homeLayout';

const blank: HomeLayoutInput = {
  assetsLoading: false, isDemoData: false,
  totalAssets: 0, totalLiabilities: 0,
  totalMonthlyIncome: 0, totalMonthlyExpense: 0,
  snapshotCount: 0, goalCount: 0,
};

describe('homeLayout 首頁要顯示哪些區塊', () => {
  it('完全空白的新使用者:收起空白的今日變化、收支摘要、走勢與每日紀錄,財務目標縮成一行', () => {
    expect(homeLayout(blank)).toEqual({
      compactKpi: true, showToday: false, showCashflow: false, showTrend: false, collapseGoals: true,
    });
  });

  it('有資產就全部顯示', () => {
    expect(homeLayout({ ...blank, totalAssets: 1000 })).toEqual({
      compactKpi: false, showToday: true, showCashflow: true, showTrend: true, collapseGoals: false,
    });
  });

  it('只有負債也算有資料', () => {
    expect(homeLayout({ ...blank, totalLiabilities: 500 }).showToday).toBe(true);
  });

  it('載入中先不收起,避免資料到了畫面跳動', () => {
    expect(homeLayout({ ...blank, assetsLoading: true })).toEqual({
      compactKpi: false, showToday: true, showCashflow: true, showTrend: true, collapseGoals: false,
    });
  });

  it('範例資料照常全部顯示', () => {
    expect(homeLayout({ ...blank, isDemoData: true }).showTrend).toBe(true);
  });

  it('已填收支但還沒資產:收支摘要照常顯示', () => {
    expect(homeLayout({ ...blank, totalMonthlyIncome: 50000 }).showCashflow).toBe(true);
    expect(homeLayout({ ...blank, totalMonthlyExpense: 30000 }).showCashflow).toBe(true);
  });

  it('已有快照或目標的區塊照常顯示', () => {
    expect(homeLayout({ ...blank, snapshotCount: 1 }).showTrend).toBe(true);
    expect(homeLayout({ ...blank, goalCount: 1 }).collapseGoals).toBe(false);
  });
});
