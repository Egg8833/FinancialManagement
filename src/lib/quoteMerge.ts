import type { StockQuote } from '../types';

/**
 * 依目前需要的代號組出報價:回應裡沒有的沿用上次的報價。
 * (單檔查詢失敗、或較早送出的請求不含剛新增的代號時,市值才不會突然跳回成本)
 */
export function pickQuotes(
  symbols: readonly string[],
  fetched: Record<string, StockQuote>,
  prev: Record<string, StockQuote>,
): Record<string, StockQuote> {
  const out: Record<string, StockQuote> = {};
  for (const s of symbols) {
    const quote = fetched[s] ?? prev[s];
    if (quote) out[s] = quote;
  }
  return out;
}
