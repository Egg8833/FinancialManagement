import { describe, it, expect } from 'vitest';
import type { AssetCategory, AssetItem } from '../types';
import { itemStaleMonths, staleItemsOf, touchCategory, withItemTimestamps, markItemsUpdated } from './assetFreshness';

const NOW = new Date('2026-12-10T00:00:00Z');
const NOW_TS = NOW.toISOString();
const OLD = '2026-06-01T00:00:00.000Z';    // 6 個月前
const RECENT = '2026-11-20T00:00:00.000Z';

const item = (id: string, updatedAt?: string): AssetItem => ({ id, name: id, amount: 100, ...(updatedAt ? { updatedAt } : {}) });
const cat = (updatedAt: string, items: AssetItem[]): AssetCategory =>
  ({ id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt, items });

describe('itemStaleMonths', () => {
  it('以項目自己的時間為準,不受類別時間影響', () => {
    const c = cat(RECENT, [item('a', OLD)]);
    expect(itemStaleMonths(c, c.items[0], NOW)).toBe(6);
    const c2 = cat(OLD, [item('a', RECENT)]);
    expect(itemStaleMonths(c2, c2.items[0], NOW)).toBeNull();
  });

  it('舊資料沒有項目時間:沿用類別時間', () => {
    const c = cat(OLD, [item('a')]);
    expect(itemStaleMonths(c, c.items[0], NOW)).toBe(6);
  });

  it('自動同步項目(股票市值)不提醒', () => {
    const c = cat(OLD, [item('auto-stocks')]);
    expect(itemStaleMonths(c, c.items[0], NOW)).toBeNull();
  });
});

describe('staleItemsOf', () => {
  it('只列出過期的手動項目', () => {
    const c = cat(RECENT, [item('old', OLD), item('new', RECENT), item('auto-stocks', OLD)]);
    expect(staleItemsOf(c, NOW).map(i => i.id)).toEqual(['old']);
  });

  it('範例資料(時間為「剛剛」)不提醒', () => {
    expect(staleItemsOf(cat('剛剛', [item('l1')]), NOW)).toEqual([]);
  });
});

describe('touchCategory', () => {
  it('更新類別時間時,先把原本的時間補到沒有時間的項目,其他過期項目仍會提醒', () => {
    const before = cat(OLD, [item('a'), item('b')]);
    const after = touchCategory(before, NOW_TS, items => markItemsUpdated(items, ['a'], NOW_TS));
    expect(after.updatedAt).toBe(NOW_TS);
    expect(staleItemsOf(after, NOW).map(i => i.id)).toEqual(['b']);
  });

  it('只是重新排序:所有過期項目都仍會提醒', () => {
    const after = touchCategory(cat(OLD, [item('a'), item('b')]), NOW_TS, items => [...items].reverse());
    expect(staleItemsOf(after, NOW).map(i => i.id)).toEqual(['b', 'a']);
  });

  it('不給修改函式(例如改類別名稱):項目不會被當成已更新', () => {
    expect(staleItemsOf(touchCategory(cat(OLD, [item('a')]), NOW_TS), NOW)).toHaveLength(1);
  });

  it('不改動傳入的物件', () => {
    const before = cat(OLD, [item('a')]);
    touchCategory(before, NOW_TS, items => markItemsUpdated(items, ['a'], NOW_TS));
    expect(before).toEqual(cat(OLD, [item('a')]));
  });
});

describe('withItemTimestamps', () => {
  it('已有時間的項目不覆蓋', () => {
    expect(withItemTimestamps(cat(OLD, [item('a', RECENT), item('b')])).items.map(i => i.updatedAt)).toEqual([RECENT, OLD]);
  });

  it('類別時間無法解析時不補', () => {
    expect(withItemTimestamps(cat('剛剛', [item('a')])).items[0]).not.toHaveProperty('updatedAt');
  });
});
