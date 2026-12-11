import { yf } from '../server/yahoo';
import { getStockNameMap } from './twse-names';
import { createSharedCache, type CacheHit } from '../server/sharedCache';
import { OPEN_TTL_MS, quoteTtlMs } from './quoteFreshness';


export type Quote = { price: number; changePercent: number; change?: number; currency: string; shortName?: string; isFund?: boolean };
export type QuoteResult = Record<string, Quote>;

/**
 * 每個代號各自快取(不同使用者、不同持股組合、不同伺服器實例皆共用)。
 * 新鮮期限依市場時段:盤中 5 分鐘,收盤後最長 1 小時(見 quoteFreshness)。
 * 值為 null 表示 Yahoo 查得到代號但沒有有效價格(下市、暫停交易…),短時間內不重查。
 * 過期報價在共用快取保留 1 天,Yahoo 失敗時當作舊資料回傳。
 */
const quoteCache = createSharedCache<Quote | null>({
  namespace: 'quote', maxEntries: 2000, ttlMs: OPEN_TTL_MS, keepMs: 24 * 60 * 60_000,
});
/** 進行中的查詢:同一實例內同一代號同時只查一次 */
const inflight = new Map<string, Promise<QuoteResult>>();
/** Yahoo 的標的類型中,本身就是一籃子標的的類型 */
const FUND_TYPES = new Set(['ETF', 'MUTUALFUND']);

async function fetchQuotes(symbols: string[]): Promise<QuoteResult> {
  const hasTW = symbols.some(s => s.endsWith('.TW') || s.endsWith('.TWO'));
  const nameMap = hasTW ? await getStockNameMap() : null;
  const quotes = await yf.quote(symbols, { return: 'object' });

  const result: QuoteResult = {};
  for (const [symbol, quote] of Object.entries(quotes)) {
    // 沒有有效價格就不回傳:前端會改以成本計算市值,而不是把市值當成 0
    const price = quote.regularMarketPrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) continue;

    let shortName = quote.shortName ?? quote.longName ?? undefined;
    if (nameMap && (symbol.endsWith('.TW') || symbol.endsWith('.TWO'))) {
      const code = symbol.replace(/\.(TWO|TW)$/, '');
      const chineseName = nameMap.get(code);
      if (chineseName) shortName = chineseName;
    }

    result[symbol] = {
      price,
      changePercent: quote.regularMarketChangePercent ?? 0,
      ...(typeof quote.regularMarketChange === 'number' ? { change: quote.regularMarketChange } : {}),
      currency: quote.currency ?? 'USD',
      shortName,
      ...(quote.quoteType ? { isFund: FUND_TYPES.has(quote.quoteType) } : {}),
    };
  }
  return result;
}

/**
 * 依代號個別快取(盤中 5 分鐘、收盤後較長,跨實例共用),只向 Yahoo 查快取中沒有(或已過期)的代號;同一代號進行中的查詢共用。
 * 查詢失敗或漏回某一檔時,有舊快取的代號回傳舊資料並標記 stale:true;所有代號都沒有任何資料時才把錯誤往外丟。
 */
export async function getQuotes(symbols: string[]): Promise<{ data: QuoteResult; stale: boolean }> {
  const unique = [...new Set(symbols)];
  const data: QuoteResult = {};
  const toFetch: string[] = [];
  const waiting = new Set<Promise<QuoteResult>>();
  const cachedHits: Map<string, CacheHit<Quote | null>> = await quoteCache.getMany(unique);

  for (const sym of unique) {
    const cached = cachedHits.get(sym);
    if (cached?.fresh) {
      if (cached.value) data[sym] = cached.value;
      continue;
    }
    const pending = inflight.get(sym);
    if (pending) waiting.add(pending);
    else toFetch.push(sym);
  }

  if (toFetch.length > 0) {
    // 寫入快取也在 promise 內等完成:serverless 回應送出後可能被凍結,背景寫入不可靠
    const batch = fetchQuotes(toFetch).then(async result => {
      const now = new Date();
      // 這次漏回、但還留有上次報價的代號不寫入:覆蓋成「沒有價格」會讓市值跳回成本(舊報價最多留 1 天)
      const known = toFetch.filter(sym => result[sym] || !cachedHits.get(sym)?.value);
      await quoteCache.setMany(known.map(sym => [sym, result[sym] ?? null, quoteTtlMs(sym, now)]));
      return result;
    });
    toFetch.forEach(sym => inflight.set(sym, batch));
    waiting.add(batch);
    batch
      .catch(() => { /* 由下方 allSettled 處理 */ })
      .finally(() => { for (const sym of toFetch) if (inflight.get(sym) === batch) inflight.delete(sym); });
  }

  let stale = false;
  let lastError: unknown;
  const settled = await Promise.allSettled(waiting);
  const fetched: QuoteResult = {};
  for (const r of settled) {
    if (r.status === 'fulfilled') Object.assign(fetched, r.value);
    else lastError = r.reason;
  }

  const missing = unique.filter(sym => !(sym in data));
  for (const sym of missing) {
    if (fetched[sym]) { data[sym] = fetched[sym]; continue; }
    const old = cachedHits.get(sym);
    if (old?.value) { data[sym] = old.value; stale = true; }
  }

  if (lastError !== undefined && Object.keys(data).length === 0 && unique.length > 0) throw lastError;
  return { data, stale };
}
