import { NextResponse } from 'next/server';
import { yf } from '../../../server/yahoo';
import { createSharedCache } from '../../../server/sharedCache';
import { isValidSymbol, DATE_RE } from '../../../lib/symbolValidation';
import { guardMarketRequest } from '../../../server/marketGuard';
import { toHistoryPoints } from '../../../lib/historyUtils';

const CACHE_TTL_MS = 5 * 60_000;
/** 瀏覽器端快取:與伺服器快取同長度;private 表示只存在使用者自己的瀏覽器,不經共用快取 */
const BROWSER_CACHE = { 'Cache-Control': `private, max-age=${CACHE_TTL_MS / 1000}` };
const historyCache = createSharedCache<unknown>({ namespace: 'history', maxEntries: 300, ttlMs: CACHE_TTL_MS });

export async function GET(request: Request) {
  const limited = await guardMarketRequest(request);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get('symbol');
  const period1 = searchParams.get('period1');
  const period2 = searchParams.get('period2') ?? new Date().toISOString().slice(0, 10);

  if (!symbol || !period1) {
    return NextResponse.json({ error: 'Missing symbol or period1' }, { status: 400 });
  }
  if (!isValidSymbol(symbol) || !DATE_RE.test(period1) || !DATE_RE.test(period2)) {
    return NextResponse.json({ error: 'Invalid symbol or date (use YYYY-MM-DD)' }, { status: 400 });
  }
  // 日期限制在合理範圍,避免任意日期組合大量查詢 Yahoo、擠掉共用快取
  const maxDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  if (period1 < '1990-01-01' || period1 > period2 || period2 > maxDate) {
    return NextResponse.json({ error: 'Date out of range' }, { status: 400 });
  }

  const cacheKey = `${symbol}:${period1}:${period2}`;
  const cached = await historyCache.get(cacheKey);
  if (cached?.fresh) {
    return NextResponse.json(cached.value, { headers: BROWSER_CACHE });
  }

  try {
    // 用 chart() 而非 historical():後者遇到任一天收盤價為 null(例如當天尚未收盤)就整段丟錯
    const { quotes } = await yf.chart(symbol, { period1, period2, interval: '1d' });
    const data = toHistoryPoints(quotes);
    await historyCache.set(cacheKey, data);
    return NextResponse.json(data, { headers: BROWSER_CACHE });
  } catch (error: unknown) {
    console.error('Error fetching history:', error instanceof Error ? error.message : String(error));
    // 有過期的舊資料就先用(不讓瀏覽器快取,下次再查一次)
    if (cached) return NextResponse.json(cached.value);
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
  }
}
