import { describe, it, expect } from 'vitest';
import { pledgeToolResult, DROP_SCENARIOS } from './pledgeTool';

const holding = (lots: number, price: number, symbol = '0050.TW') => ({ symbol, lots, price });

describe('pledgeToolResult', () => {
  // 10 張 × 100 元 = 100 萬,借 50 萬 → 200%
  const base = pledgeToolResult({ holdings: [holding(10, 100)], borrow: 500_000, ratePct: 2.4 })!;

  it('維持率 = 擔保品市值 ÷ 借款', () => {
    expect(base.collateral).toBe(1_000_000);
    expect(base.now.ratio).toBe(200);
    expect(base.now.status).toBe('safe');
  });

  it('還能跌幾 % 才到追繳線,以及每檔對應的股價', () => {
    // 追繳線市值 = 50 萬 × 130% = 65 萬 → 可跌 35%,股價 65
    expect(base.dropPctToCall).toBeCloseTo(35);
    expect(base.callPrices[0]).toBeCloseTo(65);
  });

  it('多檔擔保品以相同跌幅計算各自的追繳股價', () => {
    const r = pledgeToolResult({ holdings: [holding(5, 100), holding(1, 500, '2330.TW')], borrow: 500_000, ratePct: 0 })!;
    expect(r.collateral).toBe(1_000_000);
    expect(r.callPrices[0]).toBeCloseTo(65);
    expect(r.callPrices[1]).toBeCloseTo(325);
  });

  it('每月利息 = 借款 × 年利率 ÷ 12', () => {
    expect(base.monthlyInterest).toBeCloseTo(1000);
  });

  it('下跌情境表逐列給出維持率與狀態', () => {
    expect(base.scenarios.map(s => s.dropPct)).toEqual(DROP_SCENARIOS);
    expect(base.scenarios.find(s => s.dropPct === 20)!.sim).toMatchObject({ ratio: 160, status: 'warn' });
    expect(base.scenarios.find(s => s.dropPct === 40)!.sim).toMatchObject({ ratio: 120, status: 'danger', shortage: 50_000 });
  });

  it('已低於追繳線時可跌幅度為 0,不提供追繳股價,並算出回到警戒線的還款與補繳金額', () => {
    const r = pledgeToolResult({ holdings: [holding(10, 60)], borrow: 500_000, ratePct: 0 })!;
    expect(r.now.status).toBe('danger');
    expect(r.dropPctToCall).toBe(0);
    expect(r.callPrices).toEqual([]);
    // 60 萬 ÷ 1.66 = 361,446 → 需還 138,555;50 萬 × 1.66 − 60 萬 = 23 萬
    expect(r.repayToWarn).toBe(138_555);
    expect(r.collateralToWarn).toBe(230_000);
  });

  it('沒有借款或沒有擔保品市值時沒有結果', () => {
    expect(pledgeToolResult({ holdings: [holding(10, 100)], borrow: 0, ratePct: 0 })).toBeNull();
    expect(pledgeToolResult({ holdings: [holding(0, 100)], borrow: 1, ratePct: 0 })).toBeNull();
  });
});
