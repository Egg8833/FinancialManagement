import { vi } from 'vitest';
vi.mock('../auth', () => ({ auth: vi.fn() }));
import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/client';
import { rateLimits } from '../db/schema';
import { hitRateLimit, purgeExpiredRateLimits, clientIp } from './rateLimit';

const rule = { name: 't', limit: 2, windowMs: 60_000 };
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
});

describe('hitRateLimit', () => {
  it('時間窗內超過上限就拒絕', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect((await hitRateLimit(db, rule, 'a', now)).allowed).toBe(true);
    expect((await hitRateLimit(db, rule, 'a', now)).allowed).toBe(true);
    const third = await hitRateLimit(db, rule, 'a', now);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });

  it('不同對象各自計數', async () => {
    const now = new Date('2026-01-01T00:00:00Z');
    await hitRateLimit(db, rule, 'a', now);
    await hitRateLimit(db, rule, 'a', now);
    expect((await hitRateLimit(db, rule, 'b', now)).allowed).toBe(true);
  });

  it('時間窗過後重新計數', async () => {
    const t0 = new Date('2026-01-01T00:00:00Z');
    await hitRateLimit(db, rule, 'a', t0);
    await hitRateLimit(db, rule, 'a', t0);
    expect((await hitRateLimit(db, rule, 'a', t0)).allowed).toBe(false);
    const t1 = new Date(t0.getTime() + 61_000);
    const r = await hitRateLimit(db, rule, 'a', t1);
    expect(r.allowed).toBe(true);
    expect(r.remaining).toBe(1);
  });

  it('purgeExpiredRateLimits 只刪過期的', async () => {
    const t0 = new Date('2026-01-01T00:00:00Z');
    await hitRateLimit(db, rule, 'old', t0);
    await hitRateLimit(db, { ...rule, windowMs: 10 * 60_000 }, 'new', t0);
    await purgeExpiredRateLimits(db, new Date(t0.getTime() + 2 * 60_000));
    const rows = await db.select().from(rateLimits);
    expect(rows.map(r => r.key)).toEqual(['t:new']);
  });
});

describe('clientIp', () => {
  it('優先使用 x-real-ip,其次 x-forwarded-for 第一個', () => {
    expect(clientIp(new Request('http://x', { headers: { 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' } }))).toBe('1.1.1.1');
    expect(clientIp(new Request('http://x', { headers: { 'x-forwarded-for': '2.2.2.2, 3.3.3.3' } }))).toBe('2.2.2.2');
    expect(clientIp(new Request('http://x'))).toBe('unknown');
  });
});

describe('limitUserWrite', () => {
  it('超過上限丟 429;資料庫異常時放行', async () => {
    const { limitUserWrite, RATE_LIMITS } = await import('./rateLimit');
    await db.insert(rateLimits).values({ key: 'write:u1', count: RATE_LIMITS.userWrite.limit, resetAt: new Date(Date.now() + 60_000) });
    await expect(limitUserWrite(db, 'u1')).rejects.toMatchObject({ status: 429 });
    const broken = { insert: () => { throw new Error('relation "rate_limits" does not exist'); } } as unknown as Db;
    await expect(limitUserWrite(broken, 'u1')).resolves.toBeUndefined();
  });
});
