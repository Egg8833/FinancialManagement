import type { FinancialGoal, AssetCategory } from '../types';

/** 目標是否有連結任何資產或持股(有連結時「目前已存」改為自動計算) */
export function hasLinks(goal: Pick<FinancialGoal, 'linkedAssetItemIds' | 'linkedStockIds'>): boolean {
  return !!(goal.linkedAssetItemIds?.length || goal.linkedStockIds?.length);
}

/** 淨資產目標固定 id(全站只有一個) */
export const NET_WORTH_GOAL_ID = 'goal-networth';

export function netWorthGoalOf(goals: FinancialGoal[]): FinancialGoal | undefined {
  return goals.find(g => g.trackNetWorth);
}

/** 設定淨資產目標金額:已有就改金額,沒有就新增;金額 <= 0 時移除 */
export function upsertNetWorthGoal(goals: FinancialGoal[], targetAmount: number): FinancialGoal[] {
  const existing = netWorthGoalOf(goals);
  if (!(targetAmount > 0)) return existing ? goals.filter(g => g !== existing) : goals;
  if (existing) return goals.map(g => (g === existing ? { ...g, targetAmount } : g));
  return [{
    id: NET_WORTH_GOAL_ID, name: '淨資產目標', targetAmount, currentAmount: 0,
    color: '#6366f1', icon: 'retirement', trackNetWorth: true,
  }, ...goals];
}

/**
 * 目標目前金額:追蹤淨資產時 = 淨資產;有連結時 = 連結資產金額 + 連結持股市值(TWD);否則為手動填的 currentAmount。
 * stockValues 為 StockItem.id → 市值(TWD)。
 */
export function resolveCurrentAmount(
  goal: Pick<FinancialGoal, 'currentAmount' | 'linkedAssetItemIds' | 'linkedStockIds' | 'trackNetWorth'>,
  assets: AssetCategory[],
  stockValues: Record<string, number> = {},
  netWorth?: number,
): number {
  if (goal.trackNetWorth && netWorth !== undefined) return netWorth;
  if (!hasLinks(goal)) return goal.currentAmount;
  const allItems = assets.flatMap(cat => cat.items);
  const assetSum = (goal.linkedAssetItemIds ?? []).reduce((sum, id) => {
    const item = allItems.find(i => i.id === id);
    return sum + (item?.amount ?? 0);
  }, 0);
  const stockSum = (goal.linkedStockIds ?? []).reduce((sum, id) => sum + (stockValues[id] ?? 0), 0);
  return assetSum + stockSum;
}

export function getLinkedItemIds(goals: FinancialGoal[], excludeGoalId?: string): Set<string> {
  return new Set(
    goals
      .filter(g => g.id !== excludeGoalId)
      .flatMap(g => g.linkedAssetItemIds ?? [])
  );
}

/** 已被其他目標連結的持股(一檔持股只計入一個目標,避免重複計算) */
export function getLinkedStockIds(goals: FinancialGoal[], excludeGoalId?: string): Set<string> {
  return new Set(
    goals
      .filter(g => g.id !== excludeGoalId)
      .flatMap(g => g.linkedStockIds ?? [])
  );
}
