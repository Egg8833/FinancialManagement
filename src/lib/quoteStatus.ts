import type { StockItem, StockQuote } from '../types';

export type QuoteStatus =
  /** 沒有持股、報價還在查、或全部正常 */
  | { kind: 'ok' }
  /** 查詢失敗或伺服器回傳舊資料:missing 為沒有任何報價(以成本計)的代號 */
  | { kind: 'failed'; missing: string[] }
  /** 查詢成功但有代號查不到(多半是代號打錯或已下市) */
  | { kind: 'missing'; missing: string[] };

const display = (symbol: string) => symbol.replace(/\.TWO?$/, '');

/** 持股中沒有報價的代號(去重、去掉 .TW/.TWO) */
export function missingQuoteSymbols(items: StockItem[], quotes: Record<string, StockQuote | undefined>): string[] {
  const out = new Set<string>();
  for (const i of items) if (i.shares > 0 && !quotes[i.symbol]) out.add(display(i.symbol));
  return [...out];
}

export function quoteStatus(p: {
  items: StockItem[];
  quotes: Record<string, StockQuote | undefined>;
  lastUpdated: string;
  quoteError: boolean;
}): QuoteStatus {
  if (!p.items.some(i => i.shares > 0)) return { kind: 'ok' };
  const missing = missingQuoteSymbols(p.items, p.quotes);
  if (p.quoteError) return { kind: 'failed', missing };
  if (p.lastUpdated && missing.length > 0) return { kind: 'missing', missing };
  return { kind: 'ok' };
}

/**
 * 今天的自動快照要不要先等:查價失敗、而且有持股只能以成本計時,
 * 記下來的淨值會失真(之後走勢圖、變動原因都會把它當成股價漲跌),等下次查價成功再記。
 */
export function shouldDeferSnapshot(status: QuoteStatus): boolean {
  return status.kind === 'failed' && status.missing.length > 0;
}
