import type { AssetCategory, AssetItem } from '../types';
import { staleMonths } from './dateUtils';

/** 自動同步項目(如股票市值)由報價計算,沒有「太久沒更新」的問題 */
const isAuto = (item: AssetItem) => item.id.startsWith('auto-');

/** 項目幾個月沒更新;未過期、自動項目或時間無法解析時回 null。舊資料沒有項目時間,沿用類別時間 */
export function itemStaleMonths(cat: AssetCategory, item: AssetItem, now: Date = new Date()): number | null {
  return isAuto(item) ? null : staleMonths(item.updatedAt ?? cat.updatedAt, now);
}

/** 類別中太久沒更新的手動項目 */
export function staleItemsOf(cat: AssetCategory, now: Date = new Date()): AssetItem[] {
  return cat.items.filter(i => itemStaleMonths(cat, i, now) !== null);
}

/** 替還沒有時間的項目補上類別時間;類別時間無法解析(範例資料的「剛剛」)時不補 */
export function withItemTimestamps(cat: AssetCategory): AssetCategory {
  if (Number.isNaN(Date.parse(cat.updatedAt))) return cat;
  return { ...cat, items: cat.items.map(i => (i.updatedAt || isAuto(i) ? i : { ...i, updatedAt: cat.updatedAt })) };
}

/** 把指定項目標記為剛更新(或剛確認金額仍正確) */
export function markItemsUpdated(items: AssetItem[], ids: string[], ts: string): AssetItem[] {
  return items.map(i => (ids.includes(i.id) ? { ...i, updatedAt: ts } : i));
}

/**
 * 修改類別並更新類別時間。先把原本的類別時間補到各項目,
 * 否則沿用類別時間的舊項目會因為別的項目被修改而變成「剛更新」。
 */
export function touchCategory(
  cat: AssetCategory, ts: string, fn: (items: AssetItem[]) => AssetItem[] = items => items,
): AssetCategory {
  const stamped = withItemTimestamps(cat);
  return { ...stamped, items: fn(stamped.items), updatedAt: ts };
}
