import * as Sentry from '@sentry/nextjs';
import { baseSentryOptions } from './lib/sentryOptions';

/** 伺服器啟動時初始化 Sentry(Node.js 與 Edge 執行環境共用同一份設定) */
export function register() {
  Sentry.init(baseSentryOptions());
}

/** Next.js 捕捉到的伺服器錯誤(頁面渲染、Route Handler、Server Action)送到 Sentry */
export const onRequestError = Sentry.captureRequestError;
