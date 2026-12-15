import { sentryEnabled } from './lib/sentryOptions';

// 前端錯誤監控:只收錯誤;刻意不啟用 Session Replay(會錄到畫面上的財務資料)。
// 延後載入:頁面載入完成後再等 3 秒、瀏覽器閒置才下載 SDK(load 事件時 app 往往還在取登入狀態、渲染首屏),
// 不跟首屏的程式搶頻寬與 CPU;未設定 DSN 時完全不下載。
// 代價是頁面最開頭(SDK 載入前)的錯誤收不到。
if (sentryEnabled() && typeof window !== 'undefined') {
  const start = () => { void import('./lib/sentryClient').then(m => m.startSentry()); };
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 5000 }) : start());
  const whenIdle = () => { setTimeout(idle, 3000); };
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });
}
