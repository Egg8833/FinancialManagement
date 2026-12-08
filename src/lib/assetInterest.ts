import type { AssetCategory } from '../types';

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
