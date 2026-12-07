"use client";

import { useEffect, useState } from 'react';
import type { MarketIndexPoint } from '../types';
import { MARKET_SYMBOLS, marketPointFromBars } from '../lib/marketIndex';
import { localDateStr } from '../lib/dateUtils';
import { fetchHistoryBars } from '../lib/apiClient';

const DAY = 24 * 60 * 60 * 1000;

/**
 * 舊快照沒有存大盤時,以歷史收盤價補出當天的指數點數與漲跌。
 * enabled 為 false(快照本身已有 market)時不查詢。
 */
export function useMarketForDate(date: string | undefined, enabled: boolean): MarketIndexPoint[] | null {
  const [state, setState] = useState<{ date: string; points: MarketIndexPoint[] } | null>(null);

  useEffect(() => {
    if (!enabled || !date) return;
    const ctrl = new AbortController();
    const d = new Date(`${date}T12:00:00`);
    const p1 = localDateStr(new Date(d.getTime() - 14 * DAY));
    const p2 = localDateStr(new Date(d.getTime() + DAY));
    (async () => {
      const points = await Promise.all(MARKET_SYMBOLS.map(async sym => {
        const bars = await fetchHistoryBars(sym, p1, p2, ctrl.signal);
        return bars ? marketPointFromBars(sym, bars, date) : null;
      }));
      if (!ctrl.signal.aborted) setState({ date, points: points.filter((p): p is MarketIndexPoint => p !== null) });
    })();
    return () => ctrl.abort();
  }, [date, enabled]);

  return enabled && state && state.date === date ? state.points : null;
}
