"use client";

import { useMemo } from 'react';
import { useStockContext } from '../context/StockContext';
import { quoteStatus, type QuoteStatus } from '../lib/quoteStatus';

/** 股價查詢狀態(失敗/部分代號查不到),總覽與投資頁的提示、自動快照共用 */
export function useQuoteStatus(): QuoteStatus {
  const { stockItems, stockQuotes, lastUpdated, quoteError } = useStockContext();
  return useMemo(
    () => quoteStatus({ items: stockItems, quotes: stockQuotes, lastUpdated, quoteError }),
    [stockItems, stockQuotes, lastUpdated, quoteError],
  );
}
