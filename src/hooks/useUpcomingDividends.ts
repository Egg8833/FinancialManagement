"use client";

import { useEffect, useState } from 'react';
import type { AnnouncedDividend, PastDividend } from '../lib/upcomingDividends';

export type UpcomingDividendData = {
  announced: Record<string, AnnouncedDividend>;
  history: Record<string, PastDividend[]>;
};

const EMPTY: UpcomingDividendData = { announced: {}, history: {} };
const BATCH = 50; // 與 /api/dividends/upcoming 的 MAX_SYMBOLS 一致
const TTL_MS = 30 * 60 * 1000;

// 績效頁、股利日曆同時掛載時共用同一個請求
const cache = new Map<string, { at: number; promise: Promise<UpcomingDividendData> }>();

async function load(symbols: string[]): Promise<UpcomingDividendData> {
  const out: UpcomingDividendData = { announced: {}, history: {} };
  for (let i = 0; i < symbols.length; i += BATCH) {
    try {
      const res = await fetch(`/api/dividends/upcoming?symbols=${encodeURIComponent(symbols.slice(i, i + BATCH).join(','))}`);
      if (!res.ok) continue;
      const data = await res.json();
      Object.assign(out.announced, data.announced ?? {});
      Object.assign(out.history, data.history ?? {});
    } catch {
      // 單批失敗不影響其他批;前端會退回用自己的股利紀錄推估
    }
  }
  return out;
}

/** 持有代號的已公告除息(台股證交所/櫃買、美股 Yahoo)與近一年多的市場除息紀錄 */
export function useUpcomingDividends(symbols: string[]): UpcomingDividendData {
  const key = [...new Set(symbols)].sort().join(',');
  const [data, setData] = useState<{ key: string; value: UpcomingDividendData }>({ key: '', value: EMPTY });

  useEffect(() => {
    if (!key) return;
    let hit = cache.get(key);
    if (!hit || Date.now() - hit.at > TTL_MS) {
      hit = { at: Date.now(), promise: load(key.split(',')) };
      cache.set(key, hit);
    }
    let alive = true;
    hit.promise.then(value => { if (alive) setData({ key, value }); });
    return () => { alive = false; };
  }, [key]);

  return data.key === key ? data.value : EMPTY;
}
