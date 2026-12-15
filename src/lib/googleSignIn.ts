import { signIn } from 'next-auth/react';
import { setGuestHint } from './guestHint';

/** 開始 Google 登入:先清掉「未登入」提示,登入回來時才會等確認,不會先閃一下本機資料 */
export function signInWithGoogle() {
  setGuestHint(false);
  return signIn('google');
}
