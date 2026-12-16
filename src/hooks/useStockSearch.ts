"use client";
import { useEffect, useState } from 'react';
import { apiTry } from '../lib/apiClient';
import { MAX_QUERY_LENGTH, type StockNameHit } from '../lib/stockNameSearch';

/** 台股代號/中文名稱搜尋(打字停 250ms 才查);enabled 為 false 或查無時回傳空陣列 */
export function useStockSearch(query: string, enabled: boolean): StockNameHit[] {
  const [hits, setHits] = useState<StockNameHit[]>([]);
  const q = query.trim();
  useEffect(() => {
    if (!enabled || !q || q.length > MAX_QUERY_LENGTH) { setHits([]); return; }
    let alive = true;
    const t = setTimeout(async () => {
      const data = await apiTry<{ results?: StockNameHit[] }>('/api/twse-name', { query: { q } });
      if (alive) setHits(data?.results ?? []);
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q, enabled]);
  return hits;
}
