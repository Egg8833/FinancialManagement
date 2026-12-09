import { describe, it, expect, vi } from 'vitest';
import { createAppStateStore, type StateEntry } from './appStateStore';
import { ConflictError, type EntityRepository } from '../repositories/types';
import {
  isMonthlyYearKey, mergeMonthlyRecords,
  monthlyStorageKeys, planMonthlyWrites, splitMonthlyRecordsByYear, persistMonthlyRecords,
} from './monthlyRecordsStorage';
import type { MonthRecord } from '../types';

const rec = (amount: number): MonthRecord => ({
  income: [{ id: `i${amount}`, name: 'x', amount, category: 'General', isRecurring: true }],
  expense: [],
});

describe('monthlyRecordsStorage', () => {
  it('辨識年度鍵', () => {
    expect(isMonthlyYearKey('monthlyRecords:2026')).toBe(true);
    expect(isMonthlyYearKey('monthlyRecords:26')).toBe(false);
    expect(isMonthlyYearKey('monthlyRecords')).toBe(false);
    expect(monthlyStorageKeys({ goals: [], 'monthlyRecords:2026': {}, monthlyRecords: {} }))
      .toEqual(['monthlyRecords:2026']);
  });

  it('合併所有年度鍵,忽略其他鍵(含舊版整包鍵)', () => {
    const a = rec(1), b = rec(2), c = rec(3);
    const merged = mergeMonthlyRecords({
      monthlyRecords: { '2024-12': a },
      'monthlyRecords:2025': { '2025-12': a },
      'monthlyRecords:2026': { '2026-01': b, '2026-02': c },
      other: { '2027-01': a },
    });
    expect(merged).toEqual({ '2025-12': a, '2026-01': b, '2026-02': c });
  });

  it('非物件的值略過', () => {
    expect(mergeMonthlyRecords({ 'monthlyRecords:2025': [1, 2], 'monthlyRecords:2026': 'bad' })).toEqual({});
  });


  it('依年份切分', () => {
    const a = rec(1);
    expect(splitMonthlyRecordsByYear({ '2025-12': a, '2026-01': a, junk: a })).toEqual({
      '2025': { '2025-12': a }, '2026': { '2026-01': a },
    });
  });

  it('只寫入有變動的年度', () => {
    const a = rec(1), b = rec(2);
    const prev = { '2025-12': a, '2026-01': a };
    const next = { ...prev, '2026-01': b };
    expect(planMonthlyWrites(prev, next)).toEqual([
      { key: 'monthlyRecords:2026', value: { '2026-01': b } },
    ]);
  });

  it('整年清空時寫入空物件;沒變動則不寫', () => {
    const a = rec(1);
    expect(planMonthlyWrites({ '2025-01': a }, {})).toEqual([{ key: 'monthlyRecords:2025', value: {} }]);
    const same = { '2025-01': a };
    expect(planMonthlyWrites(same, { ...same })).toEqual([]);
  });

});

describe('persistMonthlyRecords', () => {
  const recA = rec(1), recB = rec(2), recC = rec(3);

  /** 只記錄寫入、不會衝突的簡易 state:updater 以目前 map 中該鍵的值為基礎 */
  function simpleState(map: Record<string, unknown>, ok: (key: string) => boolean = () => true) {
    const writes: [string, unknown][] = [];
    return {
      writes,
      getMap: () => map,
      updateValue: async (k: string, updater: (prev: unknown) => unknown) => {
        writes.push([k, updater(map[k])]);
        return ok(k);
      },
    };
  }

  it('只寫入有變動的年度,函式型更新以目前值為基礎', async () => {
    const state = simpleState({ 'monthlyRecords:2025': { '2025-12': recA }, 'monthlyRecords:2026': { '2026-01': recA } });
    const ok = await persistMonthlyRecords(state, prev => ({ ...prev, '2026-02': recB }));
    expect(ok).toBe(true);
    expect(state.writes).toEqual([['monthlyRecords:2026', { '2026-01': recA, '2026-02': recB }]]);
  });

  it('任一年度寫入失敗時回傳 false', async () => {
    const state = simpleState({}, k => k !== 'monthlyRecords:2026');
    const ok = await persistMonthlyRecords(state, { '2025-12': recA, '2026-01': recA });
    expect(ok).toBe(false);
  });

  it('其他裝置同時改了同一年的另一個月:撞版本後以最新雲端值重算,兩邊的修改都保留', async () => {
    const rows = new Map<string, StateEntry>([['monthlyRecords:2026', { id: 'monthlyRecords:2026', value: { '2026-01': recA } }]]);
    let conflictOnce = true;
    const repo = {
      getAll: async () => [...rows.values()],
      create: async (e: StateEntry) => { rows.set(e.id, e); },
      update: async (e: StateEntry) => {
        if (conflictOnce) {
          conflictOnce = false;
          // 另一台裝置先存了 2026-03
          rows.set(e.id, { id: e.id, value: { '2026-01': recA, '2026-03': recC } });
          throw new ConflictError();
        }
        rows.set(e.id, e);
      },
      remove: async () => {},
      replaceAll: async () => {},
    } satisfies EntityRepository<StateEntry>;
    const onConflict = vi.fn();
    const store = createAppStateStore(repo, { onConflict });
    await store.load();

    const ok = await persistMonthlyRecords(
      { getMap: () => store.getSnapshot().map, updateValue: store.updateValue },
      prev => ({ ...prev, '2026-02': recB }),
    );

    expect(ok).toBe(true);
    expect(onConflict).not.toHaveBeenCalled();
    expect(rows.get('monthlyRecords:2026')?.value).toEqual({ '2026-01': recA, '2026-02': recB, '2026-03': recC });
  });
});
