import * as Sentry from '@sentry/nextjs';

/**
 * 回報「已被程式接住、Next.js 看不到」的錯誤(API 500、排程中個別使用者失敗、ErrorBoundary)。
 * Sentry 未啟用時不做任何事。tags 只放非個資的分類資訊。
 */
export function reportError(error: unknown, tags?: Record<string, string>): void {
  try {
    Sentry.captureException(error, tags ? { tags } : undefined);
  } catch {
    // 回報失敗不影響原本流程
  }
}
