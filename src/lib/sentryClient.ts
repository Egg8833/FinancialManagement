import { init } from '@sentry/nextjs';
import { baseSentryOptions } from './sentryOptions';

/**
 * 前端 Sentry 啟動。用具名匯入(而不是動態匯入整個套件),
 * 讓建置能去掉沒用到的 Session Replay、使用者回饋等模組。
 */
export function startSentry() {
  init({
    ...baseSentryOptions(),
    // 經由本站轉送(見 app/sentry-tunnel/route.ts)
    tunnel: '/sentry-tunnel',
  });
}
