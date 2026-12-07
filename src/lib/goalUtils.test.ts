import { describe, it, expect } from 'vitest';
import { resolveCurrentAmount, getLinkedItemIds, getLinkedStockIds } from './goalUtils';
import type { FinancialGoal } from '../types';
import type { AssetCategory } from '../types';

const mkGoal = (overrides: Partial<FinancialGoal> = {}): FinancialGoal => ({
  id: 'g1', name: 'Test', targetAmount: 100000, currentAmount: 50000,
  color: '#6366f1', icon: 'other', ...overrides,
});

const mkAssets = (): AssetCategory[] => [
  {
    id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt: '',
    items: [
      { id: 'a1', name: '銀行活存', amount: 300000 },
      { id: 'a2', name: '支付寶', amount: 150000 },
    ],
  },
  {
    id: 'investment', title: '投資', description: '', colorClass: '', bgClass: '', updatedAt: '',
    items: [
      { id: 'a3', name: '加密貨幣', amount: 100000 },
    ],
  },
];

describe('resolveCurrentAmount', () => {
  it('returns currentAmount when linkedAssetItemIds is undefined', () => {
    const goal = mkGoal({ currentAmount: 50000 });
    expect(resolveCurrentAmount(goal, mkAssets())).toBe(50000);
  });

  it('returns currentAmount when linkedAssetItemIds is empty array', () => {
    const goal = mkGoal({ currentAmount: 50000, linkedAssetItemIds: [] });
    expect(resolveCurrentAmount(goal, mkAssets())).toBe(50000);
  });

  it('sums linked asset items when linkedAssetItemIds is set', () => {
    const goal = mkGoal({ linkedAssetItemIds: ['a1', 'a3'] });
    expect(resolveCurrentAmount(goal, mkAssets())).toBe(400000);
  });

  it('silently skips orphan ids', () => {
    const goal = mkGoal({ linkedAssetItemIds: ['a1', 'orphan-id'] });
    expect(resolveCurrentAmount(goal, mkAssets())).toBe(300000);
  });
});

describe('getLinkedItemIds', () => {
  it('returns ids linked by a single goal', () => {
    const goals = [mkGoal({ id: 'g1', linkedAssetItemIds: ['a1', 'a2'] })];
    expect(getLinkedItemIds(goals)).toEqual(new Set(['a1', 'a2']));
  });

  it('excludes ids from the specified goal', () => {
    const goals = [mkGoal({ id: 'g1', linkedAssetItemIds: ['a1', 'a2'] })];
    expect(getLinkedItemIds(goals, 'g1')).toEqual(new Set());
  });

  it('aggregates ids from multiple goals excluding specified', () => {
    const goals = [
      mkGoal({ id: 'g1', linkedAssetItemIds: ['a1'] }),
      mkGoal({ id: 'g2', linkedAssetItemIds: ['a2', 'a3'] }),
    ];
    expect(getLinkedItemIds(goals, 'g1')).toEqual(new Set(['a2', 'a3']));
  });

  it('returns empty set when no goals have links', () => {
    const goals = [mkGoal({ id: 'g1' })];
    expect(getLinkedItemIds(goals)).toEqual(new Set());
  });
});

describe('連結持股', () => {
  it('持股市值與資產金額加總', () => {
    const goal = mkGoal({ linkedAssetItemIds: ['a1'], linkedStockIds: ['s1', 's2'] });
    expect(resolveCurrentAmount(goal, mkAssets(), { s1: 1000, s2: 500 })).toBe(301500);
  });
  it('只連結持股時忽略手動金額', () => {
    const goal = mkGoal({ currentAmount: 99, linkedStockIds: ['s1'] });
    expect(resolveCurrentAmount(goal, mkAssets(), { s1: 1000 })).toBe(1000);
  });
  it('持股已賣出(找不到市值)時以 0 計', () => {
    const goal = mkGoal({ linkedStockIds: ['gone'] });
    expect(resolveCurrentAmount(goal, mkAssets(), {})).toBe(0);
  });
  it('getLinkedStockIds 排除自己', () => {
    const goals = [mkGoal({ id: 'g1', linkedStockIds: ['s1'] }), mkGoal({ id: 'g2', linkedStockIds: ['s2'] })];
    expect(getLinkedStockIds(goals, 'g1')).toEqual(new Set(['s2']));
  });
});

describe('淨資產目標', () => {
  it('upsertNetWorthGoal:新增、修改、金額為 0 時移除', async () => {
    const { upsertNetWorthGoal, netWorthGoalOf } = await import('./goalUtils');
    const added = upsertNetWorthGoal([], 10_000_000);
    expect(netWorthGoalOf(added)).toMatchObject({ targetAmount: 10_000_000, trackNetWorth: true });
    const updated = upsertNetWorthGoal(added, 20_000_000);
    expect(updated).toHaveLength(1);
    expect(updated[0].targetAmount).toBe(20_000_000);
    expect(upsertNetWorthGoal(updated, 0)).toEqual([]);
  });

  it('追蹤淨資產的目標,目前金額 = 淨資產', async () => {
    const { resolveCurrentAmount } = await import('./goalUtils');
    expect(resolveCurrentAmount({ currentAmount: 5, trackNetWorth: true }, [], {}, 1234)).toBe(1234);
    expect(resolveCurrentAmount({ currentAmount: 5 }, [], {}, 1234)).toBe(5);
  });
});
