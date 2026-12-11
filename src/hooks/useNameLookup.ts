"use client";
import { useState, useEffect } from 'react';
import { apiTry } from '../lib/apiClient';

const nameCache = new Map<string, string>();

/** 查代號名稱:台股優先用中文名單,查無再用報價的名稱;'' = 確定沒有名稱,null = 查詢失敗(之後可再試) */
export async function lookupSymbolName(symbol: string): Promise<string | null> {
  if (/\.(TW|TWO)$/.test(symbol)) {
    const data = await apiTry<{ name?: string | null }>('/api/twse-name', { query: { code: symbol.replace(/\.(TW|TWO)$/, '') } });
    if (data?.name) return data.name;
  }
  const quotes = await apiTry<Record<string, { shortName?: string } | undefined>>('/api/quote', { query: { symbols: symbol } });
  return quotes ? quotes[symbol]?.shortName || '' : null;
}

export function useNameLookup(symbol: string): string {
  const [name, setName] = useState(() => nameCache.get(symbol) ?? '');
  useEffect(() => {
    if (!symbol) { setName(''); return; }
    if (nameCache.has(symbol)) { setName(nameCache.get(symbol)!); return; }
    let alive = true;
    const t = setTimeout(async () => {
      const found = await lookupSymbolName(symbol);
      if (found !== null) nameCache.set(symbol, found);
      if (alive) setName(found ?? '');
    }, 500);
    return () => { alive = false; clearTimeout(t); };
  }, [symbol]);
  return name;
}
