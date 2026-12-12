import type { Metadata } from 'next';
import Script from 'next/script';
import '../index.css';
import { ClientLayout } from '../components/ClientLayout';
import { THEME_INIT_SCRIPT } from '../lib/theme';
import { resolveSiteUrl } from '../lib/siteInfo';

export const metadata: Metadata = {
  metadataBase: new URL(resolveSiteUrl(process.env)),
  title: {
    default: '資產羅盤 Compass - 個人資產管理',
    // 子頁面只需給頁名,例如「投資組合 - 資產羅盤」
    template: '%s - 資產羅盤',
  },
  description: '追蹤資產、負債、現金流與投資，掌握你的財務方向',
  applicationName: '資產羅盤',
  // 分享到 LINE / FB / X 的預覽;預覽圖為同目錄的 opengraph-image.png
  openGraph: {
    type: 'website',
    locale: 'zh_TW',
    siteName: '資產羅盤 Compass',
    title: '資產羅盤 Compass - 個人資產管理',
    description: '追蹤資產、負債、現金流與投資，掌握你的財務方向',
    url: '/',
  },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning:head 的主題腳本會在 hydration 前替 <html> 加上 .dark
    <html lang="zh-TW" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#4f46e5" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="資產羅盤" />
      </head>
      <body>
        <ClientLayout>{children}</ClientLayout>
        {/* Service Worker 只在正式環境註冊:開發模式的 chunk 檔名不含 hash,
            被 SW 快取後會一直拿到舊程式碼;開發時順手移除先前註冊的 SW 與快取。 */}
        <Script id="sw-register" strategy="afterInteractive">{process.env.NODE_ENV === 'production' ? `
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('/sw.js');
    });
  }
` : `
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function(regs) {
      regs.forEach(function(r) { r.unregister(); });
    });
    if (window.caches) caches.keys().then(function(keys) { keys.forEach(function(k) { caches.delete(k); }); });
  }
`}</Script>
      </body>
    </html>
  );
}
