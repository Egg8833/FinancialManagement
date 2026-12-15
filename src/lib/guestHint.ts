/**
 * 「上次確認是未登入」提示(localStorage,不含個人資料)。
 * 有提示時不必等登入狀態確認就直接顯示訪客資料(4G 手機約省半秒);
 * 開始 Google 登入前必須先清除(見 googleSignIn.ts),否則登入回來會先閃一下本機資料。
 */
export const GUEST_HINT_KEY = 'compass-confirmed-guest';

const storageOrNull = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function hasGuestHint(storage: Storage | null = storageOrNull()): boolean {
  try {
    return storage?.getItem(GUEST_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGuestHint(on: boolean, storage: Storage | null = storageOrNull()): void {
  try {
    if (on) storage?.setItem(GUEST_HINT_KEY, '1');
    else storage?.removeItem(GUEST_HINT_KEY);
  } catch {
    // 無痕模式等無法寫入:只是少了加速,不影響功能
  }
}

/** 是否要等登入狀態確認才顯示內容:確認前若直接渲染,已登入者會先看到訪客的本機/範例資料再跳成雲端資料 */
export function waitForSession({ sessionStatus, mode, guestHinted }: {
  sessionStatus: 'loading' | 'authenticated' | 'unauthenticated';
  mode: 'guest' | 'cloud';
  guestHinted: boolean;
}): boolean {
  return sessionStatus === 'loading' && mode === 'guest' && !guestHinted;
}
