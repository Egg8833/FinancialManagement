import { yf } from './yahoo';
import { createTtlCache } from '../lib/ttlCache';
import { createSharedCache } from './sharedCache';
import { dateStrInTimeZone } from '../lib/dateUtils';
import { getMarket } from '../lib/stockUtils';
import { mapWithConcurrency } from '../lib/concurrency';
import {
  parseTwseExDividends, parseTpexExDividends, type AnnouncedDividend, type PastDividend,
} from '../lib/upcomingDividends';
import { fetchDividendHistory } from './dividendHistory';

/**
 * 下一次除息的資料來源(API 與每日排程共用):
 *  announced — 已公告者(台股查證交所/櫃買中心預告表,其他查 Yahoo)
 *  history   — 近 400 天的市場除息紀錄,供推估尚未公告的下一次
 * 結果有快取:台股預告表在實例記憶體;Yahoo 的結果放共用快取,所有實例共用。
 */
export type UpcomingDividendData = {
  announced: Record<string, AnnouncedDividend>;
  history: Record<string, PastDividend[]>;
};

const TWSE_URL = 'https://openapi.twse.com.tw/v1/exchangeReport/TWT48U_ALL';
const TPEX_URL = 'https://www.tpex.org.tw/openapi/v1/tpex_exright_prepost';
const HOUR = 60 * 60 * 1000;
/** 同時對 Yahoo 發出的請求數上限(排程一次處理很多代號時避免被限流) */
const YAHOO_CONCURRENCY = 8;

// 台股預告表一天更新一次;整張表快取 6 小時,失敗時沿用舊資料
const twCache = createTtlCache<Map<string, AnnouncedDividend>>({ maxEntries: 2, ttlMs: 6 * HOUR });
// 美股逐檔查 Yahoo(null = 查過但沒有已公告的除息日)
const usCache = createSharedCache<AnnouncedDividend | null>({ namespace: 'div-announced', maxEntries: 1000, ttlMs: 12 * HOUR });
const historyCache = createSharedCache<PastDividend[]>({ namespace: 'div-recent', maxEntries: 1000, ttlMs: 12 * HOUR });

async function loadRecentHistory(symbol: string): Promise<PastDividend[]> {
  const cached = await historyCache.get(symbol);
  if (cached?.fresh) return cached.value;
  try {
    const from = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
    const list = await fetchDividendHistory(symbol, from);
    await historyCache.set(symbol, list);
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
  const cached = await usCache.get(symbol);
  if (cached?.fresh) return cached.value;
  try {
    const q = await yf.quoteSummary(symbol, { modules: ['calendarEvents'] });
    const ev = q.calendarEvents;
    const exDate = ev?.exDividendDate ? new Date(ev.exDividendDate).toISOString().slice(0, 10) : null;
    const payDate = ev?.dividendDate ? new Date(ev.dividendDate).toISOString().slice(0, 10) : undefined;
    // Yahoo 只給日期,金額以最近一次配息估算
    const value = exDate && exDate >= today ? { exDate, payDate, dividendPerShare: null } : null;
    await usCache.set(symbol, value);
    return value;
  } catch (e) {
    console.error('[dividends/upcoming] yahoo failed:', symbol, e instanceof Error ? e.message : String(e));
    return cached?.value ?? null;
  }
}

export async function getUpcomingDividendData(symbols: string[], today = dateStrInTimeZone()): Promise<UpcomingDividendData> {
  const unique = [...new Set(symbols)];
  const tw = unique.filter(s => getMarket(s) === '台股');
  const others = unique.filter(s => getMarket(s) !== '台股');

  // 一次批次從共用快取載入到記憶體,之後逐檔查詢直接命中記憶體,不必每檔各打一次 Redis
  await Promise.all([usCache.getMany(others), historyCache.getMany(unique)]);

  const [twse, tpex, us, histories] = await Promise.all([
    tw.length ? loadTable('twse') : Promise.resolve(new Map<string, AnnouncedDividend>()),
    tw.length ? loadTable('tpex') : Promise.resolve(new Map<string, AnnouncedDividend>()),
    mapWithConcurrency(others, YAHOO_CONCURRENCY, async s => [s, await loadYahoo(s, today)] as const),
    mapWithConcurrency(unique, YAHOO_CONCURRENCY, async s => [s, await loadRecentHistory(s)] as const),
  ]);

  const announced: Record<string, AnnouncedDividend> = {};
  for (const s of tw) {
    const code = s.replace(/\.(TW|TWO)$/i, '');
    const hit = twse.get(code) ?? tpex.get(code);
    if (hit && hit.exDate >= today) announced[s] = hit;
  }
  for (const [s, v] of us) if (v) announced[s] = v;
  const history = Object.fromEntries(histories.filter(([, h]) => h.length > 0));
  return { announced, history };
}
