import { createSharedCache } from '../server/sharedCache';
import otcNames from './otcNames.json';
import { searchNameMap, type StockNameHit } from './stockNameSearch';

/**
 * 台股中文簡稱(上市 + 上櫃,含 ETF)。名單一天只變動一次,放共用快取讓所有伺服器實例共用;
 * 來源都抓不到時沿用舊名單,報價本身不受影響(只是名稱顯示英文)。
 */
type NameMap = Map<string, string>;

const HOUR = 60 * 60 * 1000;
const CACHE_KEY = 'tw';
const cache = createSharedCache<[code: string, name: string][]>({
  namespace: 'tw-names', maxEntries: 1, ttlMs: 12 * HOUR, keepMs: 14 * 24 * HOUR,
});
/** 抓取失敗後隔多久再試(避免來源停機時每次報價都卡在逾時) */
const RETRY_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 6_000;

/** 依優先順序:公司簡稱優先,每日行情表補上 ETF 等沒有公司資料的代號 */
const SOURCES = [
  { url: 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L', code: '公司代號', name: '公司簡稱' },
  { url: 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', code: 'Code', name: 'Name' },
];
/**
 * 上櫃名單隨程式附帶,不即時抓:正式站在美國的主機連櫃買中心會一直等到逾時,連帶拖慢報價。
 * 更新方式:在台灣的電腦執行 npm run names:otc 後提交(新上櫃的股票在更新前顯示報價來源的名稱)。
 */
const OTC_ENTRIES = Object.entries(otcNames as Record<string, string>);
/** 股票(4 碼)與 ETF、ETN(0 開頭);其餘(權證、受益證券等)不收 */
const WANTED = /^(\d{4}|0\d{4,5}[A-Z]?)$/;

async function fetchSource({ url, code, name }: (typeof SOURCES)[number]): Promise<[string, string][]> {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows: unknown = await res.json();
  if (!Array.isArray(rows)) throw new Error('unexpected payload');
  return (rows as Record<string, string | undefined>[]).flatMap(r => {
    const c = r[code]?.trim();
    const n = r[name]?.trim();
    return c && n && WANTED.test(c) ? [[c, n] as [string, string]] : [];
  });
}

let current: { entries: [string, string][]; map: NameMap } | null = null;
let inflight: Promise<NameMap> | null = null;
let retryAt = 0;

/** 同一份名單只轉一次 Map;上櫃轉上市者以證交所的名稱為準 */
function toMap(entries: [string, string][]): NameMap {
  if (current?.entries !== entries) current = { entries, map: new Map([...OTC_ENTRIES, ...entries]) };
  return current.map;
}

async function load(): Promise<NameMap> {
  const cached = await cache.get(CACHE_KEY);
  if (cached?.fresh || Date.now() < retryAt) return toMap(cached?.value ?? []);

  const results = await Promise.allSettled(SOURCES.map(fetchSource));
  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length > 0) {
    retryAt = Date.now() + RETRY_MS;
    console.error('[tw-names] failed sources:', failed.map(r => String((r as PromiseRejectedResult).reason)).join('; '));
  }
  // 抓失敗的來源沿用舊名單的內容
  const merged: NameMap = new Map();
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    for (const [c, n] of r.value) if (!merged.has(c)) merged.set(c, n);
  }
  for (const [c, n] of cached?.value ?? []) if (!merged.has(c)) merged.set(c, n);

  const entries = [...merged];
  // 有來源失敗就不當成新鮮資料存起來,稍後再試;先記在記憶體供這段時間使用
  if (failed.length === 0) await cache.set(CACHE_KEY, entries);
  else if (failed.length < SOURCES.length) await cache.setMany([[CACHE_KEY, entries, RETRY_MS]]);
  return toMap(entries);
}

export function getStockNameMap(): Promise<NameMap> {
  inflight ??= load().finally(() => { inflight = null; });
  return inflight;
}

export async function getChineseName(code: string): Promise<string | null> {
  return (await getStockNameMap()).get(code.trim()) ?? null;
}

/** 代號或中文名稱搜尋(新增持股的下拉選單) */
export async function searchStockNames(query: string, limit = 8): Promise<StockNameHit[]> {
  return searchNameMap(await getStockNameMap(), query, limit);
}
