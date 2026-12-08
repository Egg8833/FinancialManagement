import * as Sentry from '@sentry/nextjs';
import { baseSentryOptions } from './lib/sentryOptions';

// 前端錯誤監控:只收錯誤;刻意不啟用 Session Replay(會錄到畫面上的財務資料)
Sentry.init({
  ...baseSentryOptions(),
  // 經由本站轉送(見 app/sentry-tunnel/route.ts)
  tunnel: '/sentry-tunnel',
});
