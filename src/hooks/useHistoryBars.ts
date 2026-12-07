"use client";

import { useEffect, useState } from 'react';
import { localDateStr } from '../lib/dateUtils';
import type { DailyBar } from '../lib/portfolioSeries';

/**
 * 取一組代號近 days 天的每日收盤價(/api/history,伺服器端有快取)。
 * 個別代號查詢失敗時該代號為空陣列,不影響其他代號。
 */
export function useHistoryBars(symbols: string[], days: number): {
  bars: Map<string, DailyBar[]>; loading: boolean; error: boolean;
} {
  const key = [...new Set(symbols)].sort().join(',');
  const [state, setState] = useState<{ key: string; bars: Map<string, DailyBar[]>; error: boolean } | null>(null);

  useEffect(() => {
    const list = key ? key.split(',') : [];
    if (list.length === 0) return;
    const ctrl = new AbortController();
    const now = new Date();
    const p2 = localDateStr(now);
    const p1 = localDateStr(new Date(now.getTime() - days * 24 * 60 * 60 * 1000));

    (async () => {
      let failed = 0;
      const results = await Promise.all(list.map(async (symbol): Promise<[string, DailyBar[]]> => {
        try {
          const res = await fetch(
            `/api/history?symbol=${encodeURIComponent(symbol)}&period1=${p1}&period2=${p2}`,
            { signal: ctrl.signal },
          );
          if (!res.ok) { failed++; return [symbol, []]; }
          return [symbol, (await res.json()) as DailyBar[]];
        } catch {
          failed++;
          return [symbol, []];
        }
      }));
      if (ctrl.signal.aborted) return;
      setState({ key: `${key}|${days}`, bars: new Map(results), error: failed === list.length });
    })();

    return () => ctrl.abort();
  }, [key, days]);

  if (!key) return { bars: EMPTY, loading: false, error: false };
  const current = state?.key === `${key}|${days}` ? state : null;
  return { bars: current?.bars ?? EMPTY, loading: !current, error: current?.error ?? false };
}

const EMPTY = new Map<string, DailyBar[]>();
