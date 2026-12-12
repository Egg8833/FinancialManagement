import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { signIn } from '../../auth';
import { VISITED_COOKIE, VISITED_MAX_AGE } from '../../lib/landing';

/**
 * 首頁介紹頁的按鈕:記下「用過網站」後進 app(?login=1 則直接走 Google 登入)。
 * 用一般連結而非 <Link>,避免預先載入就寫入 cookie;不需要 JS 也能用。
 */
export async function GET(request: NextRequest) {
  (await cookies()).set(VISITED_COOKIE, '1', { maxAge: VISITED_MAX_AGE, path: '/', sameSite: 'lax' });
  if (request.nextUrl.searchParams.get('login') === '1') {
    await signIn('google', { redirectTo: '/' });
  }
  redirect('/');
}
