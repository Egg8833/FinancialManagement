/**
 * 舊版資料的「生息資產」(stakingType: 'earn')與質押借款存在同一個清單;
 * 生息資產已改為資產卡片上的年利率項目,這類舊資料一律忽略,避免被當成借款計入負債。
 */
export function dropLegacyEarn<T extends object>(items: T[]): T[] {
  return items.filter(i => (i as { stakingType?: unknown }).stakingType !== 'earn');
}
