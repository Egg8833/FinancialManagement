import { describe, it, expect } from 'vitest';
import { buildHealthActions, type HealthActionInput } from './healthActions';
import type { MetricResult } from './healthScore';

const debtMetric = (score: number): MetricResult => ({
  key: 'debt', label: '負債', score, rawValue: 0, benchmark: '負債比 ≤ 30%', advice: '',
});

/** 各項都達標的基準狀態:6 個月預備金、投資 40%、儲蓄率 30%、負債滿分 */
const healthy: HealthActionInput = {
  totalMonthlyIncome: 100_000,
  totalMonthlyExpense: 70_000,
  monthlyNetCashFlow: 30_000,
  monthlyPrincipalRepaid: 0,
  totalAssets: 1_000_000,
  totalLiabilities: 0,
  liquidAssets: 420_000,
  investmentAssets: 400_000,
  debtMetric: debtMetric(100),
};

describe('buildHealthActions', () => {
  it('全部達標時沒有行動項目', () => {
    expect(buildHealthActions(healthy)).toEqual([]);
  });

  it('預備金不足:補足 6 個月支出,不到 3 個月為高優先', () => {
    const [a] = buildHealthActions({ ...healthy, liquidAssets: 140_000 }); // 2 個月
    expect(a).toMatchObject({ key: 'liquidity', amount: 280_000, isMonthly: false, priority: '高', href: '/' });
    // 2 個月 → 分數 20,補滿可加 (100-20)*0.2 = 16 分
    expect(a.scoreGain).toBe(16);
  });

  it('負債:算出降到負債比 30% 要還的金額', () => {
    const [a] = buildHealthActions({ ...healthy, totalLiabilities: 500_000, debtMetric: debtMetric(30) });
    expect(a).toMatchObject({ key: 'debt', amount: 200_000, priority: '高', current: '負債比 50.0%' });
    expect(a.scoreGain).toBe(Math.round(70 * 0.25));
  });

  it('負債比已達標但分數未滿(還款負擔重):改提示降低月付,金額為 0', () => {
    const [a] = buildHealthActions({ ...healthy, totalLiabilities: 100_000, debtMetric: debtMetric(80) });
    expect(a).toMatchObject({ key: 'debt', amount: 0, action: '降低每月還款負擔', priority: '中' });
  });

  it('儲蓄率:還貸款本金算儲蓄,不足部分以每月金額呈現', () => {
    const [a] = buildHealthActions({ ...healthy, monthlyNetCashFlow: 5_000, monthlyPrincipalRepaid: 5_000 });
    expect(a).toMatchObject({ key: 'savings', amount: 20_000, isMonthly: true, priority: '低' });
  });

  it('依建議順序排列:預備金 → 儲蓄 → 投資(投資優先度較高也排在後面)', () => {
    const items = buildHealthActions({
      ...healthy,
      liquidAssets: 70_000,           // 1 個月 → 基本預備金
      investmentAssets: 100_000,      // 10% → 投資
      monthlyNetCashFlow: 15_000,     // 15% → 儲蓄
    });
    expect(items.map(i => [i.key, i.priority])).toEqual([
      ['liquidity', '高'], ['savings', '低'], ['investment', '中'],
    ]);
    expect(items.every(i => i.reason.length > 0)).toBe(true);
  });

  it('入不敷出排第一;有負債時先還債再談投資', () => {
    const items = buildHealthActions({
      ...healthy,
      monthlyNetCashFlow: -5_000,
      investmentAssets: 100_000,
      totalLiabilities: 3_000_000,
      debtMetric: { key: 'debt', label: '負債狀況', score: 30, rawValue: 0.6, benchmark: '負債比 ≤ 30%', advice: '' },
    });
    const keys = items.map(i => i.key);
    expect(keys[0]).toBe('savings');
    expect(keys.indexOf('debt')).toBeLessThan(keys.indexOf('investment'));
  });
});

describe('投資比率的行動文字', () => {
  it('扣掉 6 個月預備金後的閒置現金足夠時,建議轉入投資', () => {
    const [a] = buildHealthActions({ ...healthy, liquidAssets: 800_000, investmentAssets: 100_000 });
    expect(a).toMatchObject({ key: 'investment', action: '將閒置現金轉入投資', amount: 300_000 });
  });

  it('閒置現金不夠時不能叫人把沒有的現金轉去投資', () => {
    const [a] = buildHealthActions({ ...healthy, totalAssets: 12_000_000, liquidAssets: 730_000, investmentAssets: 1_000_000 });
    expect(a).toMatchObject({ key: 'investment', action: '逐步增加投資，還差' });
  });
});

describe('buildHealthActions:投資過度集中', () => {
  const topStock = (valueTWD: number) => ({ name: '台積電', valueTWD });

  it('單一個股超過投資 30%:列出要分散的金額', () => {
    const items = buildHealthActions({ ...healthy, topStock: topStock(220_000) }); // 55% → 50 分
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ key: 'concentration', current: '台積電占投資 55%', amount: 100_000, isMonthly: false, priority: '中', href: '/stocks' });
    expect(items[0].scoreGain).toBe(Math.round(50 * 0.15));
  });

  it('投資占金融資產超過 80%:列出要移到現金或穩定資產的金額', () => {
    const items = buildHealthActions({ ...healthy, liquidAssets: 420_000, totalAssets: 4_200_000, investmentAssets: 3_780_000 }); // 90%
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ key: 'investment', target: '≤ 80%', amount: 420_000, priority: '低' });
    expect(items[0].scoreGain).toBe(Math.round(25 * 0.15));
  });

  it('只修好其中一項不會加分時,不列出那一項', () => {
    const items = buildHealthActions({
      ...healthy, totalAssets: 4_200_000, investmentAssets: 3_780_000, topStock: topStock(3_780_000 * 0.9),
    });
    expect(items.map(i => i.key)).toEqual(['concentration']);
    // 個股分散後仍受投資占比 90%(75 分)限制,只能從 0 加到 75
    expect(items[0].scoreGain).toBe(Math.round(75 * 0.15));
  });

  it('個股占比在 30% 以內不列', () => {
    expect(buildHealthActions({ ...healthy, topStock: topStock(120_000) })).toEqual([]);
  });

  it('投資太少的差額以金融資產計算,不把自用住宅算進去', () => {
    // 總資產 1,100 萬,房子 1,000 萬;金融資產 100 萬中投資 10 萬,補到 40% 還差 30 萬
    const actions = buildHealthActions({
      ...healthy, totalAssets: 11_000_000, fixedAssets: 10_000_000, liquidAssets: 900_000, investmentAssets: 100_000,
    });
    const inv = actions.find(a => a.key === 'investment');
    expect(inv).toMatchObject({ amount: 300_000, current: '占金融資產 10.0%' });
  });
});
