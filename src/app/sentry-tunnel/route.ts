// 前端錯誤經由本站轉送到 Sentry:不需在 CSP 開放外部網域、使用者 IP 不直接送到 Sentry、不易被擋廣告外掛攔截。
// 只轉送給伺服器 SDK 設定的 DSN,不轉送 cookie 等標頭。
export { POST } from '@sentry/nextjs/tunnel';
