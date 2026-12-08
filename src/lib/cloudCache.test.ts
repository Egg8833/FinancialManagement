import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const KEY = 'compass-cloud-cache-v1';
let mem: Map<string, string>;

/** 每個測試重新載入模組(模組內有讀取一次的狀態),並換一份乾淨的 localStorage */
async function load() {
  vi.resetModules();
  return import('./cloudCache');
}

function seed(value: unknown) {
  mem.set(KEY, JSON.stringify(value));
}

function saved() {
  const raw = mem.get(KEY);
  return raw ? JSON.parse(raw) : null;
}

beforeEach(() => {
  vi.useFakeTimers();
  mem = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cloudCache', () => {
  it('沒有快取時 hasCloudCache 為 false', async () => {
    const c = await load();
    expect(c.hasCloudCache()).toBe(false);
    expect(c.getCachedPart('state')).toBeUndefined();
  });

  it('讀得到未過期的快取,且同一次開站回傳同一個參考', async () => {
    seed({ uid: 'u1', at: Date.now(), parts: { assets: [{ id: 'a' }] } });
    const c = await load();
    expect(c.hasCloudCache()).toBe(true);
    const a = c.getCachedPart<unknown[]>('assets');
    expect(a).toEqual([{ id: 'a' }]);
    expect(c.getCachedPart('assets')).toBe(a);
  });

  it('超過登入有效期的快取不使用', async () => {
    const c0 = await load();
    seed({ uid: 'u1', at: Date.now() - c0.CLOUD_CACHE_MAX_AGE_MS - 1, parts: { assets: [] } });
    const c = await load();
    expect(c.hasCloudCache()).toBe(false);
  });

  it('格式錯誤的快取當作沒有', async () => {
    mem.set(KEY, '{not json');
    const c = await load();
    expect(c.hasCloudCache()).toBe(false);
  });

  it('確認使用者前不寫入;確認後合併寫入', async () => {
    const c = await load();
    c.cacheCloudPart('state', { a: 1 });
    vi.runAllTimers();
    expect(saved()).toBeNull();

    c.setCloudCacheUser('u1');
    vi.runAllTimers();
    expect(saved()).toMatchObject({ uid: 'u1', parts: { state: { a: 1 } } });
  });

  it('同一使用者:保留本次沒更新的舊資料', async () => {
    seed({ uid: 'u1', at: Date.now(), parts: { snapshots: [1], state: { old: true } } });
    const c = await load();
    c.setCloudCacheUser('u1');
    c.cacheCloudPart('state', { new: true });
    vi.runAllTimers();
    expect(saved().parts).toEqual({ snapshots: [1], state: { new: true } });
  });

  it('換成其他帳號:捨棄前一位使用者的資料', async () => {
    seed({ uid: 'u1', at: Date.now(), parts: { snapshots: [1] } });
    const c = await load();
    c.setCloudCacheUser('u2');
    expect(c.getCachedPart('snapshots')).toBeUndefined();
    c.cacheCloudPart('state', { b: 2 });
    vi.runAllTimers();
    expect(saved()).toMatchObject({ uid: 'u2', parts: { state: { b: 2 } } });
    expect(saved().parts.snapshots).toBeUndefined();
  });

  it('clearCloudCache 清掉儲存與尚未寫入的資料', async () => {
    seed({ uid: 'u1', at: Date.now(), parts: { state: {} } });
    const c = await load();
    c.setCloudCacheUser('u1');
    c.cacheCloudPart('state', { x: 1 });
    c.clearCloudCache();
    vi.runAllTimers();
    expect(saved()).toBeNull();
    expect(c.hasCloudCache()).toBe(false);
  });

  it('localStorage 無法使用時不丟錯', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => { throw new Error('denied'); },
    });
    const c = await load();
    expect(c.hasCloudCache()).toBe(false);
    c.setCloudCacheUser('u1');
    c.cacheCloudPart('state', {});
    expect(() => vi.runAllTimers()).not.toThrow();
    expect(() => c.clearCloudCache()).not.toThrow();
  });
});
