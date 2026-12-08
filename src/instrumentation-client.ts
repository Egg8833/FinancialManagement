import { baseSentryOptions, sentryEnabled } from './lib/sentryOptions';

// 前端錯誤監控:只收錯誤;刻意不啟用 Session Replay(會錄到畫面上的財務資料)。
// 延後載入:SDK 不放進首屏 JS;未設定 DSN 時完全不下載。代價是頁面最開頭(SDK 載入前)的錯誤收不到。
if (sentryEnabled()) {
  void import('@sentry/nextjs').then(Sentry => Sentry.init({
    ...baseSentryOptions(),
    // 經由本站轉送(見 app/sentry-tunnel/route.ts)
    tunnel: '/sentry-tunnel',
  }));
}
