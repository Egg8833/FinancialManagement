import { describe, it, expect } from 'vitest';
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
  const recA = rec(1), recB = rec(2);

  it('只寫入有變動的年度,函式型更新以目前值為基礎', async () => {
    const writes: [string, unknown][] = [];
    const setValue = async (k: string, v: unknown) => { writes.push([k, v]); return true; };
    const map = { 'monthlyRecords:2025': { '2025-12': recA }, 'monthlyRecords:2026': { '2026-01': recA } };
    const ok = await persistMonthlyRecords(map, prev => ({ ...prev, '2026-02': recB }), setValue);
    expect(ok).toBe(true);
    expect(writes).toEqual([['monthlyRecords:2026', { '2026-01': recA, '2026-02': recB }]]);
  });


  it('任一年度寫入失敗時回傳 false', async () => {
    const setValue = async (k: string) => k !== 'monthlyRecords:2026';
    const ok = await persistMonthlyRecords({}, { '2025-12': recA, '2026-01': recA }, setValue);
    expect(ok).toBe(false);
  });
});
