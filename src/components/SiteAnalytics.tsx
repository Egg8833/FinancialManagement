"use client";

import { Analytics } from '@vercel/analytics/next';
import { analyticsUrl } from '../lib/analytics';

/** 匿名使用統計;只在 Vercel 正式環境渲染(見呼叫處),網址只留路徑 */
export function SiteAnalytics({ landing = false }: { landing?: boolean }) {
  return (
    <Analytics
      beforeSend={event => {
        const url = analyticsUrl(event.url, { landing });
        return url ? { ...event, url } : null;
      }}
    />
  );
}

