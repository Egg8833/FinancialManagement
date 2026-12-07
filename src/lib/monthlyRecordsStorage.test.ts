import { describe, it, expect } from 'vitest';
import {
  LEGACY_MONTHLY_KEY, hasLegacyMonthlyData, isMonthlyYearKey, mergeMonthlyRecords,
  monthlyStorageKeys, planMonthlyWrites, splitMonthlyRecordsByYear,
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
      .toEqual(['monthlyRecords', 'monthlyRecords:2026']);
  });

  it('合併舊鍵與年度鍵,年度鍵優先', () => {
    const a = rec(1), b = rec(2), c = rec(3);
    const merged = mergeMonthlyRecords({
      [LEGACY_MONTHLY_KEY]: { '2025-12': a, '2026-01': a },
      'monthlyRecords:2026': { '2026-01': b, '2026-02': c },
      other: { '2027-01': a },
    });
    expect(merged).toEqual({ '2025-12': a, '2026-01': b, '2026-02': c });
  });

  it('非物件的值略過', () => {
    expect(mergeMonthlyRecords({ [LEGACY_MONTHLY_KEY]: [1, 2], 'monthlyRecords:2026': 'bad' })).toEqual({});
  });

  it('判斷舊鍵是否還有資料', () => {
    expect(hasLegacyMonthlyData({})).toBe(false);
    expect(hasLegacyMonthlyData({ [LEGACY_MONTHLY_KEY]: {} })).toBe(false);
    expect(hasLegacyMonthlyData({ [LEGACY_MONTHLY_KEY]: { '2026-01': rec(1) } })).toBe(true);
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

  it('搬移模式寫入所有年度', () => {
    const a = rec(1);
    const all = { '2025-01': a, '2026-01': a };
    expect(planMonthlyWrites(all, all, true).map(w => w.key))
      .toEqual(['monthlyRecords:2025', 'monthlyRecords:2026']);
  });
});
