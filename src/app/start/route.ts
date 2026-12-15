import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { VISITED_COOKIE, VISITED_MAX_AGE } from '../../lib/landing';

/**
 * 首頁介紹頁的按鈕:記下「用過網站」後進 app。
 * ?login=1:換裝置的舊使用者從介紹頁直接登入。
 * 用一般連結而非 <Link>,避免預先載入就寫入 cookie;不需要 JS 也能用。
 */
export async function GET(request: Request) {
  (await cookies()).set(VISITED_COOKIE, '1', { maxAge: VISITED_MAX_AGE, path: '/', sameSite: 'lax' });
  // 介紹頁的「已經有帳號？登入」:進 app 後直接開始 Google 登入(見 useLoginParam)
  redirect(new URL(request.url).searchParams.get('login') === '1' ? '/?login=1' : '/');
}
