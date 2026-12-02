/** 把 item 插回 index(超出範圍時夾到頭尾);用於「刪除後復原」放回原位置 */
export function insertAt<T>(list: readonly T[], item: T, index: number): T[] {
  const i = Math.max(0, Math.min(index, list.length));
  return [...list.slice(0, i), item, ...list.slice(i)];
}

/** 從清單移除指定 id,並回傳被移除的項目與原位置(找不到時 removed 為 null) */
export function removeById<T extends { id: string }>(list: readonly T[], id: string): {
  next: T[]; removed: T | null; index: number;
} {
  const index = list.findIndex(i => i.id === id);
  if (index < 0) return { next: [...list], removed: null, index: -1 };
  return { next: [...list.slice(0, index), ...list.slice(index + 1)], removed: list[index], index };
}

/** 復原:若 id 不在清單中才插回(避免重複按復原或已被其他裝置還原) */
export function restoreInto<T extends { id: string }>(list: readonly T[], item: T, index: number): T[] {
  if (list.some(i => i.id === item.id)) return [...list];
  return insertAt(list, item, index);
}
