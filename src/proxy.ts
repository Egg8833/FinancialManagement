import { NextResponse, type NextRequest } from 'next/server';
import { shouldShowLanding } from './lib/landing';

/**
 * 「/」:第一次來的訪客與搜尋引擎改顯示伺服器產生的介紹頁(網址不變),
 * 不必等 app 的 JS 載入完才看到內容。用過網站或已登入的人照常進 app。
 */
export function proxy(request: NextRequest) {
  if (!shouldShowLanding(request.cookies.getAll().map(c => c.name))) return NextResponse.next();
  return NextResponse.rewrite(new URL('/welcome', request.url));
}

export const config = {
  matcher: '/',
};
