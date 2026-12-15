"use client";

import { useStockContext } from '../context/StockContext';

/**
 * 有持股、但第一次報價還沒回來(也沒失敗):此時市值暫以成本計,
 * 淨資產、健康分數等數字先顯示骨架,避免先閃一個數字再跳成正確值。
 */
export function useQuotesPending(): boolean {
  const { stockItems, lastUpdated, quoteError } = useStockContext();
  return stockItems.length > 0 && !lastUpdated && !quoteError;
}
