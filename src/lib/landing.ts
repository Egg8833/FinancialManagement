/**
 * 首頁介紹頁:第一次來的訪客與搜尋引擎在「/」看到伺服器產生的介紹頁(見 src/proxy.ts),
 * 用過網站或已登入的人直接進 app。
 */

/** 用過網站的紀錄(app 掛載時、介紹頁按下開始時寫入),不含任何個人資料 */
export const VISITED_COOKIE = 'compass_visited';
export const VISITED_MAX_AGE = 365 * 24 * 60 * 60;

/** Auth.js 的登入 cookie:https 會加 __Secure- 前綴,內容過大時分段為 .0、.1… */
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

export function shouldShowLanding(cookieNames: string[]): boolean {
  return !cookieNames.some(n => n === VISITED_COOKIE || SESSION_COOKIE.test(n));
}

/** 瀏覽器端寫入造訪紀錄(介紹頁的內嵌腳本另有同樣邏輯) */
export function visitedCookieString(): string {
  return `${VISITED_COOKIE}=1; Max-Age=${VISITED_MAX_AGE}; Path=/; SameSite=Lax`;
}
