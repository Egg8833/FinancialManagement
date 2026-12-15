/**
 * 匿名使用統計(Vercel Web Analytics:不用 Cookie、不記錄個人資料)送出的網址。
 * 只留路徑,不送查詢參數與 #;介紹頁與 app 首頁網址都是「/」,介紹頁記成 /welcome 分開統計。
 */
export function analyticsUrl(url: string, { landing = false }: { landing?: boolean } = {}): string | null {
  try {
    const u = new URL(url);
    return `${u.origin}${landing ? '/welcome' : u.pathname}`;
  } catch {
    return null;
  }
}

/** 是否啟用統計:只在 Vercel 的正式部署(預覽、本機、CI 都不送)。只在伺服器端呼叫 */
export function analyticsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === 'production';
}
