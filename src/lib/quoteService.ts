import { yf } from '../server/yahoo';
import { getStockNameMap } from './twse-names';
import { createTtlCache } from './ttlCache';


export type Quote = { price: number; changePercent: number; currency: string; shortName?: string };
export type QuoteResult = Record<string, Quote>;

const CACHE_TTL_MS = 60_000;
/**
 * 每個代號各自快取(不同使用者、不同持股組合可共用)。
 * 值為 null 表示 Yahoo 查得到代號但沒有有效價格(下市、暫停交易…),短時間內不重查。
 */
const quoteCache = createTtlCache<Quote | null>({ maxEntries: 2000, ttlMs: CACHE_TTL_MS });
/** 進行中的查詢:同一代號同時只查一次 */
const inflight = new Map<string, Promise<QuoteResult>>();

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
      currency: quote.currency ?? 'USD',
      shortName,
    };
  }
  return result;
}

/**
 * 依代號個別快取 60 秒,只向 Yahoo 查快取中沒有(或已過期)的代號;同一代號進行中的查詢共用。
 * 查詢失敗時,有舊快取的代號回傳舊資料並標記 stale:true;所有代號都沒有任何資料時才把錯誤往外丟。
 */
export async function getQuotes(symbols: string[]): Promise<{ data: QuoteResult; stale: boolean }> {
  const unique = [...new Set(symbols)];
  const data: QuoteResult = {};
  const toFetch: string[] = [];
  const waiting = new Set<Promise<QuoteResult>>();

  for (const sym of unique) {
    const cached = quoteCache.get(sym);
    if (cached?.fresh) {
      if (cached.value) data[sym] = cached.value;
      continue;
    }
    const pending = inflight.get(sym);
    if (pending) waiting.add(pending);
    else toFetch.push(sym);
  }

  if (toFetch.length > 0) {
    const batch = fetchQuotes(toFetch);
    toFetch.forEach(sym => inflight.set(sym, batch));
    waiting.add(batch);
    batch
      .then(result => { for (const sym of toFetch) quoteCache.set(sym, result[sym] ?? null); })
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
    if (lastError === undefined) continue; // 查詢成功但沒有有效價格
    const old = quoteCache.get(sym);
    if (old?.value) { data[sym] = old.value; stale = true; }
  }

  if (lastError !== undefined && Object.keys(data).length === 0 && unique.length > 0) throw lastError;
  return { data, stale };
}
