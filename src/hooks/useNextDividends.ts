"use client";

import { useMemo } from 'react';
import { useStockContext } from '../context/StockContext';
import { mergeBySymbol } from '../lib/performanceCalc';
import { isUSDPosition } from '../lib/stockCalc';
import { localDateStr } from '../lib/dateUtils';
import { nextDividendFor, mergeDividendHistory, type NextDividend } from '../lib/upcomingDividends';
import { useUpcomingDividends } from './useUpcomingDividends';

/** 每檔持股的下次配息(已公告或依市場除息資料推估),績效分頁與股利分頁共用 */
export function useNextDividends() {
  const { stockItems, stockQuotes, dividendRecords } = useStockContext();
  const upcomingData = useUpcomingDividends(stockItems.map(s => s.symbol));
  return useMemo(() => {
    const today = localDateStr();
    const map = new Map<string, NextDividend>();
    for (const item of mergeBySymbol(stockItems)) {
      const currency: 'TWD' | 'USD' = isUSDPosition(item.symbol, stockQuotes[item.symbol]) ? 'USD' : 'TWD';
      const history = mergeDividendHistory(item.symbol, upcomingData.history[item.symbol], dividendRecords);
      const n = nextDividendFor(item.symbol, item.shares, currency, history, upcomingData.announced[item.symbol], today);
      if (n) map.set(item.symbol, n);
    }
    return { nextBySymbol: map, upcomingList: [...map.values()].sort((a, b) => a.exDate.localeCompare(b.exDate)) };
  }, [stockItems, stockQuotes, dividendRecords, upcomingData]);
}
