import { sentryEnabled } from './sentryOptions';

/**
 * 回報「已被程式接住、Next.js 看不到」的錯誤(API 500、排程中個別使用者失敗、ErrorBoundary)。
 * Sentry 未啟用時不做任何事。tags 只放非個資的分類資訊。
 * SDK 以動態載入取得,避免前端首屏 JS 帶著整個 Sentry(伺服器端已由 instrumentation 載入,幾乎沒有成本)。
 */
export function reportError(error: unknown, tags?: Record<string, string>): void {
  if (!sentryEnabled()) return;
  import('@sentry/nextjs')
    .then(Sentry => { Sentry.captureException(error, tags ? { tags } : undefined); })
    .catch(() => { /* 回報失敗不影響原本流程 */ });
}
