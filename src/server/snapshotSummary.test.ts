import { describe, it, expect } from 'vitest';
import { preserveSnapshotDetail } from './snapshotSummary';

const detail = { as: [{ k: 'a', n: '現金', a: 1 }], li: [], st: [], ex: [], inc: 0, exp: 0 };

describe('preserveSnapshotDetail', () => {
  it('送來的摘要沒有 detail 時保留伺服器上的細項', () => {
    const existing = { id: 's1', date: '2026-01-01', netWorth: 1, detail };
    const incoming = { id: 's1', date: '2026-01-01', netWorth: 2 };
    expect(preserveSnapshotDetail.needsExisting(incoming)).toBe(true);
    expect(preserveSnapshotDetail.merge(incoming, existing)).toEqual({ ...incoming, detail });
  });
  it('送來的資料自帶 detail 時以送來的為準,不需要讀既有資料', () => {
    const incoming = { id: 's1', date: '2026-01-01', detail: { ...detail, inc: 9 } };
    expect(preserveSnapshotDetail.needsExisting(incoming)).toBe(false);
    expect(preserveSnapshotDetail.merge(incoming, { id: 's1', date: '2026-01-01', detail })).toBe(incoming);
  });
  it('同 id 但日期不同不沿用', () => {
    const incoming = { id: 's1', date: '2026-01-02' };
    expect(preserveSnapshotDetail.merge(incoming, { id: 's1', date: '2026-01-01', detail })).toBe(incoming);
  });
});
