/**
 * 質押/借貸項目的類型。舊資料沒有 stakingType 欄位,一律視為「借款」(borrow)。
 * 集中在這裡判斷,避免各處各寫一次預設值。
 */
type WithStakingType = { stakingType?: string };

export const stakingTypeOf = (item: WithStakingType): 'borrow' | 'earn' =>
  item.stakingType === 'earn' ? 'earn' : 'borrow';

/** 質押借款(負債) */
export const isBorrow = (item: WithStakingType): boolean => stakingTypeOf(item) === 'borrow';

/** 活存/放貸收益(資產) */
export const isEarn = (item: WithStakingType): boolean => stakingTypeOf(item) === 'earn';
