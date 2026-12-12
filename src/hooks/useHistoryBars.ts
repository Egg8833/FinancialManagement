"use client";

import { useEffect, useState } from 'react';
import { localDateStr } from '../lib/dateUtils';
import type { DailyBar } from '../lib/portfolioSeries';
import { fetchHistoryBars } from '../lib/apiClient';
import { createHistoryCache } from '../lib/historyCache';

// 頁面內共用:持倉走勢與大盤圖、切換區間時不重複查詢
const historyCache = createHistoryCache((symbol, p1, p2) => fetchHistoryBars(symbol, p1, p2));

/**
 * 取一組代號近 days 天的每日收盤價(/api/history,伺服器端有快取)。
 * 個別代號查詢失敗時該代號為空陣列,不影響其他代號。查詢結果在頁面內共用(見 historyCache)。
 */
export function useHistoryBars(symbols: string[], days: number): {
  bars: Map<string, DailyBar[]>; loading: boolean; error: boolean;
} {
  const key = [...new Set(symbols)].sort().join(',');
  const [state, setState] = useState<{ key: string; bars: Map<string, DailyBar[]>; error: boolean } | null>(null);

  useEffect(() => {
    const list = key ? key.split(',') : [];
    if (list.length === 0) return;
    // 查詢是共用的,不能因為一個圖表卸載就中斷;只忽略過期的結果
    let stale = false;
    const today = localDateStr(new Date());

    (async () => {
      let failed = 0;
      const results = await Promise.all(list.map(async (symbol): Promise<[string, DailyBar[]]> => {
        const bars = await historyCache.load(symbol, days, today);
        if (!bars) failed++;
        return [symbol, bars ?? []];
      }));
      if (stale) return;
      setState({ key: `${key}|${days}`, bars: new Map(results), error: failed === list.length });
    })();

    return () => { stale = true; };
  }, [key, days]);

  if (!key) return { bars: EMPTY, loading: false, error: false };
  const current = state?.key === `${key}|${days}` ? state : null;
  return { bars: current?.bars ?? EMPTY, loading: !current, error: current?.error ?? false };
}

const EMPTY = new Map<string, DailyBar[]>();
