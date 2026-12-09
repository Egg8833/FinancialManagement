import type { CashFlowItem } from '../types';

/** 類別支出達預算的這個比例就提醒「快用完」 */
export const BUDGET_NEAR_RATIO = 0.9;

export interface BudgetUsage {
  category: string;
  spent: number;
  budget: number;
  /** spent / budget */
  ratio: number;
}

/**
 * 有設定月預算(> 0)且支出已達提醒門檻的類別,超支比例高的排前面。
 * 支出依每月收支的支出項目(customCategory)加總,與「類別分析」分頁的預算卡算法相同。
 */
export function budgetAlerts(
  expense: CashFlowItem[],
  budgets: Record<string, number>,
  nearRatio = BUDGET_NEAR_RATIO,
): BudgetUsage[] {
  const spentBy = new Map<string, number>();
  for (const e of expense) {
    if (!e.customCategory) continue;
    spentBy.set(e.customCategory, (spentBy.get(e.customCategory) ?? 0) + e.amount);
  }
  const out: BudgetUsage[] = [];
  for (const [category, budget] of Object.entries(budgets)) {
    if (!(budget > 0)) continue;
    const spent = spentBy.get(category) ?? 0;
    const ratio = spent / budget;
    if (ratio >= nearRatio) out.push({ category, spent, budget, ratio });
  }
  return out.sort((a, b) => b.ratio - a.ratio);
}
