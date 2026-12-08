/**
 * 登入使用者「上次看到的雲端資料」的本機快取,讓再次開站時先顯示上次的資料,
 * 不必等「確認登入 → 拉資料 → 查報價」三段網路往返。
 *
 * 規則:
 * - 只用於顯示。確認登入、雲端資料載入完成之前,各網域仍拒絕寫入(見 appStateStore、useSyncedCollection)。
 * - 只寫入「已從伺服器確認」的資料,且要等登入確認、知道使用者 id 後才落地。
 * - 超過登入有效期(7 天,見 auth.ts)的快取不使用:登入早已過期,不該再顯示。
 * - 登出、確認未登入、換成其他帳號時清除(財務資料不在共用電腦上留存)。
 */

const STORAGE_KEY = 'compass-cloud-cache-v1';
export const CLOUD_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const FLUSH_DELAY_MS = 500;

type Stored = { uid: string; at: number; parts: Record<string, unknown> };

let stored: Stored | null | undefined; // undefined = 尚未讀取
let uid: string | null = null;
let pending: Record<string, unknown> = {};
let timer: ReturnType<typeof setTimeout> | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // 部分瀏覽器的隱私模式存取 localStorage 會丟錯
  }
}

function read(now = Date.now()): Stored | null {
  if (stored !== undefined) return stored;
  stored = null;
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    const v = raw ? JSON.parse(raw) as Partial<Stored> : null;
    if (v && typeof v.uid === 'string' && typeof v.at === 'number' && v.parts && typeof v.parts === 'object'
      && now - v.at < CLOUD_CACHE_MAX_AGE_MS) {
      stored = v as Stored;
    }
  } catch { /* 格式錯誤就當作沒有快取 */ }
  return stored;
}

/** 本機是否有可用的雲端快取(代表這個瀏覽器最近有登入過) */
export function hasCloudCache(): boolean {
  return read() !== null;
}

/** 取上次的某一份資料;同一次開站內回傳同一個參考 */
export function getCachedPart<T>(name: string): T | undefined {
  return read()?.parts[name] as T | undefined;
}

function flush() {
  timer = null;
  if (!uid) return; // 還不知道是誰的資料:等登入確認
  const base = read()?.uid === uid ? stored!.parts : {};
  const next: Stored = { uid, at: Date.now(), parts: { ...base, ...pending } };
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch { /* 容量不足等:放棄快取,不影響功能 */ }
}

function scheduleFlush() {
  if (!timer) timer = setTimeout(flush, FLUSH_DELAY_MS);
}

/** 記下一份已由伺服器確認的資料(會延遲合併寫入) */
export function cacheCloudPart(name: string, value: unknown): void {
  pending[name] = value;
  scheduleFlush();
}

/** 登入確認後告知使用者 id;與快取的使用者不同時捨棄舊快取 */
export function setCloudCacheUser(id: string): void {
  if (read()?.uid !== id) stored = null;
  uid = id;
  scheduleFlush();
}

/** 登出或確認未登入時清除 */
export function clearCloudCache(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  stored = null;
  uid = null;
  pending = {};
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch { /* 忽略 */ }
}
