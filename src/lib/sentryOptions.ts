import type { BrowserOptions, Breadcrumb, ErrorEvent } from '@sentry/nextjs';

/**
 * Sentry 共用設定(前端、伺服器共用)。只收錯誤,並盡量不送出使用者資料:
 * - 未設定 NEXT_PUBLIC_SENTRY_DSN 或非正式建置時完全停用
 * - 不送使用者資訊、cookie、請求內容與標頭、堆疊區域變數;不開 Session Replay、不收效能追蹤
 * - 丟掉 console 紀錄(可能含金額等資料)
 * - 不送工作階段(使用狀態)紀錄:預設每次開頁都會送一筆,我們只需要錯誤回報
 */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

export function sentryEnabled(): boolean {
  return !!SENTRY_DSN && process.env.NODE_ENV === 'production';
}

/** 送出前移除可能含個資或財務資料的欄位 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.headers;
    delete event.request.env;
  }
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.filter(keepBreadcrumb);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = stripQueryParams(ex.value);
  }
  if (event.message) event.message = stripQueryParams(event.message);
  return event;
}

/** drizzle 的錯誤訊息會附上 SQL 參數(寫入時就是使用者的財務資料),只保留 SQL 本身 */
export function stripQueryParams(message: string): string {
  return message.replace(/\nparams:[\s\S]*$/, '\nparams: [已移除]');
}

/** console 紀錄可能含財務資料,一律不送 */
export function keepBreadcrumb(b: Breadcrumb): boolean {
  return b.category !== 'console';
}

export function baseSentryOptions(): BrowserOptions {
  return {
    dsn: SENTRY_DSN,
    enabled: sentryEnabled(),
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    // 預設會收集請求/回應內容、標頭、cookie、堆疊中的區域變數與資料庫查詢參數,這些都可能含財務資料,全部關閉
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    tracesSampleRate: 0,
    integrations: defaults => defaults.filter(i => i.name !== 'BrowserSession'),
    beforeSend: scrubEvent,
    beforeBreadcrumb: b => (keepBreadcrumb(b) ? b : null),
  };
}
