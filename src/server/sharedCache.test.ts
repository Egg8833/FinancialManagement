import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createSharedCache } from './sharedCache';

/** 模擬 Upstash REST pipeline:只實作 MGET / SET ... PX */
function mockUpstash() {
  const store = new Map<string, string>();
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const commands = JSON.parse(String(init.body)) as (string | number)[][];
    const results = commands.map(([cmd, ...args]) => {
      if (cmd === 'MGET') return { result: args.map(k => store.get(String(k)) ?? null) };
      if (cmd === 'SET') { store.set(String(args[0]), String(args[1])); return { result: 'OK' }; }
      return { error: `unsupported ${cmd}` };
    });
    return new Response(JSON.stringify(results), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { store, fetchMock };
}

let ns = 0;
const newCache = (ttlMs = 60_000) => createSharedCache<number | null>({ namespace: `t${++ns}`, maxEntries: 10, ttlMs });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('createSharedCache(未設定 Redis)', () => {
  beforeEach(() => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('KV_REST_API_URL', '');
  });

  it('只用記憶體,不呼叫 fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const c = newCache();
    await c.set('a', 1);
    expect(await c.get('a')).toEqual({ value: 1, fresh: true });
    expect(await c.get('b')).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('createSharedCache(有 Redis)', () => {
  beforeEach(() => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'tok');
  });

  it('寫入會同步到 Redis,另一個實例(新的記憶體快取)讀得到', async () => {
    const { store } = mockUpstash();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 同一 namespace 的兩個快取物件 = 兩個伺服器實例
    const instanceA = createSharedCache<number>({ namespace: 'shared', maxEntries: 10, ttlMs: 60_000 });
    const instanceB = createSharedCache<number>({ namespace: 'shared', maxEntries: 10, ttlMs: 60_000 });
    await instanceA.set('AAPL', 200);
    expect(store.size).toBe(1);
    expect(await instanceB.get('AAPL')).toEqual({ value: 200, fresh: true });
  });

  it('記憶體命中且新鮮時不打 Redis', async () => {
    const { fetchMock } = mockUpstash();
    const c = newCache();
    await c.set('a', 1);
    fetchMock.mockClear();
    await c.get('a');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('getMany 只用一次請求批次讀取', async () => {
    const { fetchMock } = mockUpstash();
    const c = newCache();
    await c.setMany([['a', 1], ['b', null]]);
    const other = createSharedCache<number | null>({ namespace: `t${ns}`, maxEntries: 10, ttlMs: 60_000 });
    fetchMock.mockClear();
    const hits = await other.getMany(['a', 'b', 'c']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(hits.get('a')).toEqual({ value: 1, fresh: true });
    expect(hits.get('b')).toEqual({ value: null, fresh: true });
    expect(hits.has('c')).toBe(false);
  });

  it('過期資料仍可讀到(fresh=false),供上游失敗時備援', async () => {
    mockUpstash();
    vi.useFakeTimers({ toFake: ['Date'] });
    const c = createSharedCache<number>({ namespace: 'exp', maxEntries: 10, ttlMs: 1000 });
    await c.set('a', 1);
    vi.advanceTimersByTime(2000);
    const other = createSharedCache<number>({ namespace: 'exp', maxEntries: 10, ttlMs: 1000 });
    expect(await other.get('a')).toEqual({ value: 1, fresh: false });
  });

  it('Redis 失敗時退回記憶體,不丟錯', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = newCache();
    await expect(c.set('a', 1)).resolves.toBeUndefined();
    expect(await c.get('a')).toEqual({ value: 1, fresh: true });
    expect(await c.get('zzz')).toBeUndefined();
  });
});

describe('createSharedCache 單筆期限', () => {
  it('setMany 可指定每筆的新鮮期限', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('KV_REST_API_URL', '');
    vi.useFakeTimers({ toFake: ['Date'] });
    const c = createSharedCache<number>({ namespace: 'per-entry', maxEntries: 10, ttlMs: 1000 });
    await c.setMany([['short', 1], ['long', 2, 10_000]]);
    vi.advanceTimersByTime(2000);
    expect(await c.get('short')).toEqual({ value: 1, fresh: false });
    expect(await c.get('long')).toEqual({ value: 2, fresh: true });
  });
});
