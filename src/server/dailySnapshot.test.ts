import { describe, it, expect, vi, beforeEach } from 'vitest';

// entityStore.ts -> apiHelpers.ts imports ../auth (next-auth);與 dailyCheck.test.ts 相同做法 mock 掉
vi.mock('../auth', () => ({ auth: vi.fn() }));

import { createTestDb, createTestUser } from '../db/testDb';
import type { Db } from '../db/client';
import { snapshots } from '../db/schema';
import { createEntityStore } from './entityStore';
import { runDailySnapshot } from './dailySnapshot';
import type { AssetSnapshot } from '../types';

const store = createEntityStore(snapshots);
let db: Db;

const snap = (id: string, date: string, netWorth = 100): AssetSnapshot =>
  ({ id, date, totalAssets: netWorth, totalLiabilities: 0, netWorth });

// 2026-12-02 06:30 UTC = 台灣 14:30
const now = () => new Date('2026-12-02T06:30:00Z');

beforeEach(async () => {
  db = await createTestDb();
});

describe('runDailySnapshot', () => {
  it('替沒有今日紀錄的使用者建立快照(日期為台灣時間),並把歷史傳給計算函式', async () => {
    await createTestUser(db, 'u1');
    await store.create(db, 'u1', 's-old', snap('s-old', '2026-12-01'));
    const compute = vi.fn(async (_db: Db, _uid: string, opts: { date: string; history: AssetSnapshot[] }) =>
      snap('s-new', opts.date, 200));

    const summary = await runDailySnapshot({ getDb: () => db, computeUserSnapshot: compute, now });

    expect(summary).toMatchObject({ date: '2026-12-02', processed: 1, created: 1, skippedExisting: 0, skippedEmpty: 0 });
    expect(compute.mock.calls[0][2].history.map(s => s.id)).toEqual(['s-old']);
    const rows = await store.getAll(db, 'u1');
    expect(rows.map(r => (r.data as AssetSnapshot).date).sort()).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('傳給計算函式的歷史只含摘要(不從資料庫讀出每筆快照的細項)', async () => {
    await createTestUser(db, 'u1');
    await store.create(db, 'u1', 's-old', { ...snap('s-old', '2026-12-01'), detail: { assets: [] } } as unknown as AssetSnapshot);
    const compute = vi.fn(async (_db: Db, _uid: string, opts: { date: string; history: AssetSnapshot[] }) =>
      snap('s-new', opts.date, 200));

    await runDailySnapshot({ getDb: () => db, computeUserSnapshot: compute, now });

    const [old] = compute.mock.calls[0][2].history;
    expect(old.id).toBe('s-old');
    expect('detail' in old).toBe(false);
  });

  it('當天已有紀錄(使用者開過網頁)就不覆蓋', async () => {
    await createTestUser(db, 'u1');
    await store.create(db, 'u1', 's-today', snap('s-today', '2026-12-02', 999));
    const compute = vi.fn();

    const summary = await runDailySnapshot({ getDb: () => db, computeUserSnapshot: compute, now });

    expect(summary).toMatchObject({ created: 0, skippedExisting: 1 });
    expect(compute).not.toHaveBeenCalled();
    const rows = await store.getAll(db, 'u1');
    expect((rows[0].data as AssetSnapshot).netWorth).toBe(999);
  });

  it('沒有資產資料的使用者不建立空白快照', async () => {
    await createTestUser(db, 'u1');
    const summary = await runDailySnapshot({ getDb: () => db, computeUserSnapshot: async () => null, now });
    expect(summary).toMatchObject({ created: 0, skippedEmpty: 1 });
    expect(await store.getAll(db, 'u1')).toEqual([]);
  });

  it('只保留最近 365 筆', async () => {
    await createTestUser(db, 'u1');
    const start = Date.UTC(2025, 11, 1);
    for (let i = 0; i < 365; i++) {
      const d = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      await store.create(db, 'u1', `s${i}`, snap(`s${i}`, d));
    }
    const summary = await runDailySnapshot({
      getDb: () => db, computeUserSnapshot: async (_d, _u, opts) => snap('s-new', opts.date), now,
    });
    expect(summary.created).toBe(1);
    const rows = await store.getAll(db, 'u1');
    expect(rows).toHaveLength(365);
    expect(rows.some(r => r.id === 's0')).toBe(false);
    expect(rows.some(r => r.id === 's-new')).toBe(true);
  });

  it('單一使用者失敗不影響其他人,並記錄失敗', async () => {
    await createTestUser(db, 'u1');
    await createTestUser(db, 'u2');
    const summary = await runDailySnapshot({
      getDb: () => db, now,
      computeUserSnapshot: async (_d, uid, opts) => {
        if (uid === 'u1') throw new Error('quote_failed');
        return snap('s-new', opts.date);
      },
    });
    expect(summary).toMatchObject({ processed: 2, created: 1 });
    expect(summary.failures).toEqual([{ userId: 'u1', error: 'quote_failed' }]);
  });
});

describe('runDailySnapshot 效能與時間預算', () => {
  it('預先批次查好的報價會傳給每位使用者的計算', async () => {
    await createTestUser(db, 'u1');
    await createTestUser(db, 'u2');
    const quotes = { '0050.TW': { price: 100, changePercent: 0, currency: 'TWD' } };
    const prefetchQuotes = vi.fn(async () => quotes);
    const compute = vi.fn(async (_d: Db, _u: string, opts: { date: string; quotes?: unknown }) => snap(`s-${_u}`, opts.date));

    await runDailySnapshot({ getDb: () => db, computeUserSnapshot: compute, prefetchQuotes, now });

    expect(prefetchQuotes).toHaveBeenCalledTimes(1);
    expect(compute.mock.calls.map(c => c[2].quotes)).toEqual([quotes, quotes]);
  });

  it('批次查價失敗不中斷,改由個別使用者自行查價', async () => {
    await createTestUser(db, 'u1');
    const compute = vi.fn(async (_d: Db, _u: string, opts: { date: string; quotes?: unknown }) => snap('s', opts.date));
    const summary = await runDailySnapshot({
      getDb: () => db, computeUserSnapshot: compute, now,
      prefetchQuotes: async () => { throw new Error('yahoo down'); },
    });
    expect(summary.created).toBe(1);
    expect(compute.mock.calls[0][2].quotes).toBeUndefined();
  });

  it('時間預算用完就停止,回報沒輪到的人數', async () => {
    for (const id of ['u1', 'u2', 'u3']) await createTestUser(db, id);
    const compute = vi.fn();
    const summary = await runDailySnapshot({ getDb: () => db, computeUserSnapshot: compute, now, timeBudgetMs: -1 });
    expect(summary.processed).toBe(0);
    expect(summary.notProcessed).toBe(3);
    expect(compute).not.toHaveBeenCalled();
  });
});
