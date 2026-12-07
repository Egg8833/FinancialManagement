"use client";
import { useState, useEffect } from 'react';
import { apiTry } from '../lib/apiClient';

const nameCache = new Map<string, string>();

export function useNameLookup(symbol: string): string {
  const [name, setName] = useState(() => nameCache.get(symbol) ?? '');
  useEffect(() => {
    if (!symbol) { setName(''); return; }
    if (nameCache.has(symbol)) { setName(nameCache.get(symbol)!); return; }
    const isTW = symbol.endsWith('.TW') || symbol.endsWith('.TWO');
    const t = setTimeout(async () => {
      const found = (n: string) => { nameCache.set(symbol, n); setName(n); };
      if (isTW) {
        const code = symbol.replace(/\.(TW|TWO)$/, '');
        const data = await apiTry<{ name?: string }>('/api/twse-name', { query: { code } });
        if (data) return found(data.name || '');
      }
      const quotes = await apiTry<Record<string, { shortName?: string } | undefined>>('/api/quote', { query: { symbols: symbol } });
      if (quotes) found(quotes[symbol]?.shortName || '');
      else setName('');
    }, 500);
    return () => clearTimeout(t);
  }, [symbol]);
  return name;
}
