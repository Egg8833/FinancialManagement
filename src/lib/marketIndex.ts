import type { MarketIndexPoint, StockQuote } from '../types';

/** 追蹤的大盤指數(Yahoo 代號) */
export const MARKET_INDICES = [
  { symbol: '^TWII', name: '台股加權', region: 'tw' },
  { symbol: '^GSPC', name: 'S&P 500', region: 'us' },
  { symbol: '^IXIC', name: '那斯達克', region: 'us' },
  { symbol: '^SOX', name: '費城半導體', region: 'us' },
] as const;

export type MarketIndexSymbol = (typeof MARKET_INDICES)[number]['symbol'];

export const MARKET_SYMBOLS: string[] = MARKET_INDICES.map(i => i.symbol);

export function marketIndexName(symbol: string): string {
  return MARKET_INDICES.find(i => i.symbol === symbol)?.name ?? symbol;
}

/** 漲跌點數:優先用 Yahoo 的 regularMarketChange,舊快取沒有時由漲跌幅反推 */
export function quoteChangePoints(q: StockQuote): number {
  if (typeof q.change === 'number' && Number.isFinite(q.change)) return q.change;
  const prev = q.price / (1 + q.changePercent / 100);
  return q.price - prev;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** 轉成存進每日快照的精簡格式(依 MARKET_INDICES 順序;沒有報價的指數略過) */
export function toMarketSnapshot(quotes: Record<string, StockQuote | undefined>): MarketIndexPoint[] {
  return MARKET_INDICES.flatMap(({ symbol }) => {
    const q = quotes[symbol];
    if (!q || !Number.isFinite(q.price) || q.price <= 0) return [];
    return [{ s: symbol, c: round2(q.price), d: round2(quoteChangePoints(q)) }];
  });
}

/** 快照中的漲跌幅(%) */
export function marketPointPct(p: MarketIndexPoint): number {
  const prev = p.c - p.d;
  return prev > 0 ? (p.d / prev) * 100 : 0;
}

/**
 * 把走勢換算成「相對區間起點的報酬率(%)」,方便不同量級(指數點數 vs 台幣市值)放在同一張圖比較。
 * 起點為 0 或不存在時回傳空陣列。
 */
export function toReturnSeries<T extends { date: string }>(
  points: T[], value: (p: T) => number,
): { date: string; pct: number }[] {
  const base = points.length ? value(points[0]) : 0;
  if (!(base > 0)) return [];
  return points.map(p => ({ date: p.date, pct: ((value(p) - base) / base) * 100 }));
}

/**
 * 由每日收盤價推算某天的指數點數與漲跌(舊快照沒有存大盤時補顯示用)。
 * 取該日(含)之前最後一個交易日,漲跌 = 與再前一個交易日相比;找不到時回傳 null。
 */
export function marketPointFromBars(
  symbol: string, bars: { date: string; close: number }[], date: string,
): MarketIndexPoint | null {
  const upto = bars.filter(b => b.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  if (upto.length < 2) return null;
  const cur = upto[upto.length - 1], prev = upto[upto.length - 2];
  return { s: symbol, c: round2(cur.close), d: round2(cur.close - prev.close) };
}
