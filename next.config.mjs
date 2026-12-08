import path from 'path';
import { withSentryConfig } from '@sentry/nextjs/config';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const isDev = process.env.NODE_ENV !== 'production';

// Content-Security-Policy:限制頁面只能從本站與必要的外部來源載入資源。
// - script 'unsafe-inline':Next.js 注入的 hydration 腳本與 Service Worker 註冊腳本是 inline;
//   要移除需改用 nonce(middleware 產生),會讓所有頁面變成動態渲染。
// - 'unsafe-eval' 只在開發模式需要(React Refresh)。
// - img:Google 大頭貼(lh3.googleusercontent.com)、股票 logo(assets.parqet.com)。
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://lh3.googleusercontent.com https://assets.parqet.com",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 可用 NEXT_DIST_DIR 指定輸出目錄,讓 `next build` 驗證時不覆寫正在跑的 `next dev`(兩者預設共用 .next)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // React Compiler:自動 memo 化元件與計算。違反 React 規則的元件會被編譯器略過(維持原行為)
  reactCompiler: true,
  outputFileTracingRoot: __dirname,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          // HSTS 只在正式環境送出,避免本機 http://localhost 被瀏覽器強制升級成 https
          ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]),
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        // Service Worker 必須每次重新驗證,否則瀏覽器可能沿用舊版 sw.js
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/chart',
        destination: '/',
        permanent: true,
      },
      {
        source: '/annual',
        destination: '/cashflow',
        permanent: true,
      },
      {
        source: '/staking',
        destination: '/debt',
        permanent: true,
      },
    ];
  },
};

// Sentry:有設定 SENTRY_AUTH_TOKEN(連同 SENTRY_ORG、SENTRY_PROJECT)時,建置時上傳 source map(上傳後從輸出刪除,不公開);
// 未設定時只包一層、不上傳。執行期是否啟用由 NEXT_PUBLIC_SENTRY_DSN 決定(見 src/lib/sentryOptions.ts)。
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  telemetry: false,
  // 只用錯誤監控:建置時移除用不到的效能追蹤、Session Replay 與除錯程式碼,縮小前端 JS
  // (之後若要開啟效能追蹤或 Replay,必須先拿掉對應的 exclude)
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeTracing: true,
    excludeReplayShadowDom: true,
    excludeReplayIframe: true,
    excludeReplayWorker: true,
  },
});
