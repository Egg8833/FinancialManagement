import { describe, it, expect } from 'vitest';
import { calculateFire, runMonteCarlo, investableNetWorth, type FireInput } from './fireCalc';

const base: FireInput = {
  currentAge: 35,
  targetRetirementAge: 55,
  currentNetWorth: 2_000_000,
  monthlyInvestment: 30_000,
  retirementMonthlyExpense: 60_000,
  annualReturnRate: 0.06,
  inflationRate: 0.02,
};

describe('calculateFire', () => {
  it('FIRE Number = 月支出（通膨調整後） × 12 × 25', () => {
    const r = calculateFire(base);
    // 20 years to retirement, 2% inflation: expense × (1.02)^20 × 12 × 25
    const expected = 60_000 * Math.pow(1.02, 20) * 12 * 25;
    expect(r.fireNumber).toBeCloseTo(expected, -3); // within 1000
  });

  it('projectionData 至少包含 1 筆資料', () => {
    expect(calculateFire(base).projectionData.length).toBeGreaterThan(0);
  });

  it('projectionData 第一筆 neutral 值等於 currentNetWorth', () => {
    const r = calculateFire(base);
    expect(r.projectionData[0].neutral).toBe(base.currentNetWorth);
  });

  it('樂觀情境達成 FIRE 早於或等於中性情境', () => {
    const r = calculateFire(base);
    if (r.optimisticFireYear && r.neutralFireYear) {
      expect(r.optimisticFireYear).toBeLessThanOrEqual(r.neutralFireYear);
    }
  });

  it('保守情境達成 FIRE 晚於或等於中性情境', () => {
    const r = calculateFire(base);
    if (r.conservativeFireYear && r.neutralFireYear) {
      expect(r.conservativeFireYear).toBeGreaterThanOrEqual(r.neutralFireYear);
    }
  });

  it('netWorth = 0 且 monthlyInvestment = 0 → 不會達成 FIRE（返回 null）', () => {
    const r = calculateFire({ ...base, currentNetWorth: 0, monthlyInvestment: 0 });
    expect(r.neutralFireYear).toBeNull();
  });

  it('已超過 FIRE Number → neutralFireYear 為當前年份', () => {
    const r = calculateFire({ ...base, currentNetWorth: 100_000_000 });
    expect(r.neutralFireYear).toBe(new Date().getFullYear());
  });
});

describe('FIRE 門檻隨時間通膨', () => {
  // 報酬率 0、每年存 120 萬,資產走勢可直接心算
  const flat: FireInput = {
    currentAge: 30, targetRetirementAge: 50, currentNetWorth: 0, monthlyInvestment: 100_000,
    retirementMonthlyExpense: 40_000, annualReturnRate: 0, inflationRate: 0.03,
  };

  it('達成年的資產足以支付「當年物價」的支出,前一年還不夠', () => {
    const r = calculateFire(flat);
    const years = r.neutralFireYear! - new Date().getFullYear();
    const need = (y: number) => 40_000 * 12 * 25 * Math.pow(1.03, y);
    expect(1_200_000 * years).toBeGreaterThanOrEqual(need(years));
    expect(1_200_000 * (years - 1)).toBeLessThan(need(years - 1));
  });

  it('目標退休年齡只影響顯示的目標金額,不影響何時達成', () => {
    expect(calculateFire({ ...flat, targetRetirementAge: 60 }).neutralFireYear).toBe(calculateFire(flat).neutralFireYear);
  });

  it('Monte Carlo 沒有波動時,達成年齡與中性情境一致(含通膨與稅率)', () => {
    const input = { ...base, taxRate: 0.1 };
    const mc = runMonteCarlo({ ...input, safeWithdrawalRate: 0.04, volatility: 0, simulations: 1, maxYears: 60 });
    expect(Math.abs(mc.medianFireAge! - calculateFire(input).neutralFireAge!)).toBeLessThanOrEqual(1);
    expect(mc.fireNumber).toBeCloseTo(calculateFire(input).fireNumber, -3);
  });
});

describe('investableNetWorth', () => {
  it('扣掉自用房、車;分期貸款月付已在支出裡,本金不重複扣,其他負債照扣', () => {
    expect(investableNetWorth({
      totalAssets: 12_510_070, fixedAssets: 10_250_000, totalLiabilities: 7_012_000, installmentPrincipal: 6_980_000,
    })).toBe(2_228_070);
  });

  it('不會是負數', () => {
    expect(investableNetWorth({ totalAssets: 100_000, fixedAssets: 0, totalLiabilities: 500_000, installmentPrincipal: 0 })).toBe(0);
  });
});
