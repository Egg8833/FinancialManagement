import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { VISITED_COOKIE, VISITED_MAX_AGE } from '../../lib/landing';

/**
 * 首頁介紹頁的按鈕:記下「用過網站」後進 app。
 * 用一般連結而非 <Link>,避免預先載入就寫入 cookie;不需要 JS 也能用。
 */
export async function GET() {
  (await cookies()).set(VISITED_COOKIE, '1', { maxAge: VISITED_MAX_AGE, path: '/', sameSite: 'lax' });
  redirect('/');
}
