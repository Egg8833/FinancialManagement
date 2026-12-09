import { describe, it, expect, vi } from 'vitest';
import { subscribeReturnToPage } from './returnToPage';

function fakeDoc(initial: DocumentVisibilityState = 'visible') {
  const target = new EventTarget() as EventTarget & { visibilityState: DocumentVisibilityState };
  target.visibilityState = initial;
  const setVisibility = (v: DocumentVisibilityState) => {
    target.visibilityState = v;
    target.dispatchEvent(new Event('visibilitychange'));
  };
  return { target: target as unknown as Document, setVisibility };
}

describe('subscribeReturnToPage', () => {
  it('離開超過門檻後回來:觸發一次', () => {
    const { target, setVisibility } = fakeDoc();
    let t = 0;
    const onReturn = vi.fn();
    subscribeReturnToPage(onReturn, { target, now: () => t, minAwayMs: 1000 });
    setVisibility('hidden');
    t = 1500;
    setVisibility('visible');
    expect(onReturn).toHaveBeenCalledOnce();
  });

  it('短暫切走(低於門檻):不觸發', () => {
    const { target, setVisibility } = fakeDoc();
    let t = 0;
    const onReturn = vi.fn();
    subscribeReturnToPage(onReturn, { target, now: () => t, minAwayMs: 1000 });
    setVisibility('hidden');
    t = 500;
    setVisibility('visible');
    expect(onReturn).not.toHaveBeenCalled();
  });

  it('沒有先隱藏就收到 visible:不觸發', () => {
    const { target, setVisibility } = fakeDoc();
    const onReturn = vi.fn();
    subscribeReturnToPage(onReturn, { target, now: () => 99_999, minAwayMs: 1000 });
    setVisibility('visible');
    expect(onReturn).not.toHaveBeenCalled();
  });

  it('訂閱時分頁已隱藏:從訂閱當下開始計時', () => {
    const { target, setVisibility } = fakeDoc('hidden');
    let t = 0;
    const onReturn = vi.fn();
    subscribeReturnToPage(onReturn, { target, now: () => t, minAwayMs: 1000 });
    t = 2000;
    setVisibility('visible');
    expect(onReturn).toHaveBeenCalledOnce();
  });

  it('取消訂閱後不再觸發', () => {
    const { target, setVisibility } = fakeDoc();
    let t = 0;
    const onReturn = vi.fn();
    const unsubscribe = subscribeReturnToPage(onReturn, { target, now: () => t, minAwayMs: 1000 });
    unsubscribe();
    setVisibility('hidden');
    t = 5000;
    setVisibility('visible');
    expect(onReturn).not.toHaveBeenCalled();
  });
});
