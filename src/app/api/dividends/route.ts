import { NextResponse } from 'next/server';
import { createSharedCache } from '../../../server/sharedCache';
import { isValidSymbol, DATE_RE } from '../../../lib/symbolValidation';
import { guardMarketRequest } from '../../../server/marketGuard';
import { fetchDividendHistory, type DividendEntry } from '../../../server/dividendHistory';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cache = createSharedCache<DividendEntry[]>({ namespace: 'dividends', maxEntries: 300, ttlMs: CACHE_TTL_MS });

export async function GET(request: Request) {
  const limited = await guardMarketRequest(request);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol');
  const from = searchParams.get('from') ?? '2020-01-01';

  if (!symbol) {
    return NextResponse.json({ error: 'Missing symbol' }, { status: 400 });
  }
  if (!isValidSymbol(symbol)) {
    return NextResponse.json({ error: 'Invalid symbol' }, { status: 400 });
  }

  if (!DATE_RE.test(from)) {
    return NextResponse.json({ error: 'Invalid from date. Use YYYY-MM-DD format.' }, { status: 400 });
  }

  const cacheKey = `${symbol}:${from}`;
  const cached = await cache.get(cacheKey);
  if (cached?.fresh) {
    return NextResponse.json(cached.value);
  }

  try {
    const dividends = await fetchDividendHistory(symbol, from);
    await cache.set(cacheKey, dividends);
    return NextResponse.json(dividends);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Error fetching dividends:', message);
    return NextResponse.json({ error: 'Failed to fetch dividends' }, { status: 500 });
  }
}
