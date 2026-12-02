import { NextResponse } from 'next/server';
import { yf } from '../../../../server/yahoo';
import { createTtlCache } from '../../../../lib/ttlCache';
import { parseSymbols } from '../../../../lib/symbolValidation';
import { localDateStr } from '../../../../lib/dateUtils';
import { getMarket } from '../../../../lib/stockUtils';
import {
  parseTwseExDividends, parseTpexExDividends, type AnnouncedDividend,
} from '../../../../lib/upcomingDividends';
import { guardMarketRequest } from '../../../../server/marketGuard';
import { fetchDividendHistory, type DividendEntry } from '../../../../server/dividendHistory';


const TWSE_URL = 'https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL';
const TPEX_URL = 'https://www.tpex.org.tw/openapi/v1/tpex_exright_prepost';

// 台股預告表一天更新一次;整張表快取 6 小時,失敗時沿用舊資料
const twCache = createTtlCache<Map<string, AnnouncedDividend>>({ maxEntries: 2, ttlMs: 6 * 60 * 60 * 1000 });
// 美股逐檔查 Yahoo,快取 12 小時(null = 查過但沒有已公告的除息日)
const usCache = createTtlCache<AnnouncedDividend | null>({ maxEntries: 500, ttlMs: 12 * 60 * 60 * 1000 });

// 近 400 天的除息紀錄(不論使用者何時買進),供前端推估下一次配息
const historyCache = createTtlCache<DividendEntry[]>({ maxEntries: 500, ttlMs: 12 * 60 * 60 * 1000 });

async function loadRecentHistory(symbol: string): Promise<DividendEntry[]> {
  const cached = historyCache.get(symbol);
  if (cached?.fresh) return cached.value;
  try {
    const from = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
    const list = await fetchDividendHistory(symbol, from);
    historyCache.set(symbol, list);
    return list;
  } catch (e) {
    console.error('[dividends/upcoming] history failed:', symbol, e instanceof Error ? e.message : String(e));
    return cached?.value ?? [];
  }
}

async function loadTable(key: 'twse' | 'tpex'): Promise<Map<string, AnnouncedDividend>> {
  const cached = twCache.get(key);
  if (cached?.fresh) return cached.value;
  try {
    const res = await fetch(key === 'twse' ? TWSE_URL : TPEX_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('unexpected payload');
    const map = key === 'twse' ? parseTwseExDividends(rows) : parseTpexExDividends(rows);
    twCache.set(key, map);
    return map;
  } catch (e) {
    console.error(`[dividends/upcoming] ${key} failed:`, e instanceof Error ? e.message : String(e));
    return cached?.value ?? new Map();
  }
}

async function loadYahoo(symbol: string, today: string): Promise<AnnouncedDividend | null> {
  const cached = usCache.get(symbol);
  if (cached?.fresh) return cached.value;
  try {
    const q = await yf.quoteSummary(symbol, { modules: ['calendarEvents'] });
    const ev = q.calendarEvents;
    const exDate = ev?.exDividendDate ? new Date(ev.exDividendDate).toISOString().slice(0, 10) : null;
    const payDate = ev?.dividendDate ? new Date(ev.dividendDate).toISOString().slice(0, 10) : undefined;
    // Yahoo 只給日期,金額由前端以最近一次配息估算
    const value = exDate && exDate >= today ? { exDate, payDate, dividendPerShare: null } : null;
    usCache.set(symbol, value);
    return value;
  } catch (e) {
    console.error('[dividends/upcoming] yahoo failed:', symbol, e instanceof Error ? e.message : String(e));
    return cached?.value ?? null;
  }
}

/**
 * 下一次除息資料:
 *  announced — 已公告者(台股查證交所/櫃買中心預告表,其他查 Yahoo)
 *  history   — 近 400 天的除息紀錄,供推估尚未公告的下一次
 */
export async function GET(request: Request) {
  const limited = await guardMarketRequest(request);
  if (limited) return limited;

  const parsed = parseSymbols(new URL(request.url).searchParams.get('symbols') ?? '');
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const today = localDateStr();
  const tw = parsed.symbols.filter(s => getMarket(s) === '台股');
  const others = parsed.symbols.filter(s => getMarket(s) !== '台股');

  const [twse, tpex, us, histories] = await Promise.all([
    tw.length ? loadTable('twse') : Promise.resolve(new Map<string, AnnouncedDividend>()),
    tw.length ? loadTable('tpex') : Promise.resolve(new Map<string, AnnouncedDividend>()),
    Promise.all(others.map(async s => [s, await loadYahoo(s, today)] as const)),
    Promise.all(parsed.symbols.map(async s => [s, await loadRecentHistory(s)] as const)),
  ]);

  const announced: Record<string, AnnouncedDividend> = {};
  for (const s of tw) {
    const code = s.replace(/\.(TW|TWO)$/i, '');
    const hit = twse.get(code) ?? tpex.get(code);
    if (hit && hit.exDate >= today) announced[s] = hit;
  }
  for (const [s, v] of us) if (v) announced[s] = v;
  const history: Record<string, DividendEntry[]> = Object.fromEntries(histories.filter(([, h]) => h.length > 0));
  return NextResponse.json({ announced, history });
}
