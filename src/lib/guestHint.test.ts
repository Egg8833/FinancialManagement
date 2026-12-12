import { describe, it, expect } from 'vitest';
import { hasGuestHint, setGuestHint, waitForSession } from './guestHint';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); },
    clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; },
  };
}

describe('guestHint', () => {
  it('設定、清除未登入提示', () => {
    const s = fakeStorage();
    expect(hasGuestHint(s)).toBe(false);
    setGuestHint(true, s);
    expect(hasGuestHint(s)).toBe(true);
    setGuestHint(false, s);
    expect(hasGuestHint(s)).toBe(false);
  });

  it('localStorage 無法使用時視為沒有提示、不拋錯', () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } } as unknown as Storage;
    expect(hasGuestHint(broken)).toBe(false);
    expect(() => setGuestHint(true, broken)).not.toThrow();
  });
});

describe('waitForSession(是否要等登入狀態確認才顯示內容)', () => {
  it('確認中、訪客模式、沒有提示:要等(避免已登入者先看到本機資料)', () => {
    expect(waitForSession({ sessionStatus: 'loading', mode: 'guest', guestHinted: false })).toBe(true);
  });
  it('上次確認是未登入:不等,直接顯示', () => {
    expect(waitForSession({ sessionStatus: 'loading', mode: 'guest', guestHinted: true })).toBe(false);
  });
  it('有雲端快取(cloud)或已確認:不等', () => {
    expect(waitForSession({ sessionStatus: 'loading', mode: 'cloud', guestHinted: false })).toBe(false);
    expect(waitForSession({ sessionStatus: 'unauthenticated', mode: 'guest', guestHinted: false })).toBe(false);
    expect(waitForSession({ sessionStatus: 'authenticated', mode: 'cloud', guestHinted: true })).toBe(false);
  });
});
