import type { AssetCategory, AssetItem, StakingItem } from '../types';
import { isEarn } from './stakingType';

/** 有年利率的資產項目每月利息合計(台幣;外幣項目以換算後的台幣金額計) */
export function monthlyInterestFromAssets(categories: AssetCategory[]): number {
  let total = 0;
  for (const cat of categories) {
    for (const item of cat.items) {
      if (item.apy && item.apy > 0 && item.amount > 0) total += item.amount * item.apy / 100 / 12;
    }
  }
  return total;
}

/** 搬移後的資產項目 id(用來判斷是否已搬過,避免重複) */
export const migratedEarnItemId = (stakingId: string) => `earn-${stakingId}`;

/**
 * 舊版「生息資產」(負債頁 staking earn)搬到總覽的「流動資金」卡片:
 * 每筆變成一個帶年利率的資產項目;已搬過(id 已存在)的不重複加入。
 * 已結清(closedDate)的不搬,原樣留在 staking。沒有要搬的回傳 null。
 */
export function planEarnMigration(
  assets: AssetCategory[],
  stakingItems: StakingItem[],
): { categoryId: string | null; newItems: AssetItem[]; remainingStaking: StakingItem[] } | null {
  const earn = stakingItems.filter(i => isEarn(i) && !i.closedDate);
  if (earn.length === 0) return null;
  const existingIds = new Set(assets.flatMap(c => c.items.map(i => i.id)));
  const newItems: AssetItem[] = earn
    .filter(s => !existingIds.has(migratedEarnItemId(s.id)))
    .map(s => {
      const platform = s.protocol && s.protocol !== 'Custom' && s.protocol !== s.name ? `（${s.protocol}）` : '';
      const item: AssetItem = { id: migratedEarnItemId(s.id), name: `${s.name}${platform}`, amount: s.value };
      if (s.apy > 0) item.apy = s.apy;
      return item;
    });
  const liquid = assets.find(c => c.id === 'liquid') ?? assets.find(c => c.title.includes('流動'));
  return {
    categoryId: liquid?.id ?? null,
    newItems,
    remainingStaking: stakingItems.filter(i => !(isEarn(i) && !i.closedDate)),
  };
}
