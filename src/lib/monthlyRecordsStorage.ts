import type { MonthRecord } from '../types';

/**
 * 每月收支在雲端 app_state 的儲存方式:依年份拆成多個鍵(monthlyRecords:2026 …),
 * 編輯某個月只需上傳該年度,避免整包歷史越存越大(單一值有 1MB 上限)、也降低多裝置衝突。
 * 舊版整包存在 LEGACY_MONTHLY_KEY;讀取時與年度鍵合併(年度鍵優先),前端會自動搬移後清空舊鍵。
 */
export const LEGACY_MONTHLY_KEY = 'monthlyRecords';
export const MONTHLY_YEAR_PREFIX = 'monthlyRecords:';

export type MonthlyRecords = Record<string, MonthRecord>;

export const monthlyYearKey = (year: string) => `${MONTHLY_YEAR_PREFIX}${year}`;

export function isMonthlyYearKey(key: string): boolean {
  return key.startsWith(MONTHLY_YEAR_PREFIX) && /^\d{4}$/.test(key.slice(MONTHLY_YEAR_PREFIX.length));
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** 舊鍵是否還有資料(需要搬移) */
export function hasLegacyMonthlyData(map: Record<string, unknown>): boolean {
  const legacy = map[LEGACY_MONTHLY_KEY];
  return isPlainObject(legacy) && Object.keys(legacy).length > 0;
}

/** 與合併結果相關的鍵(舊鍵 + 所有年度鍵),依名稱排序,供判斷是否需要重算 */
export function monthlyStorageKeys(map: Record<string, unknown>): string[] {
  return Object.keys(map).filter(k => k === LEGACY_MONTHLY_KEY || isMonthlyYearKey(k)).sort();
}

/** 合併舊鍵與年度鍵為單一 { 'YYYY-MM': MonthRecord };值形狀不驗證(伺服器端另行寬鬆驗證) */
export function mergeMonthlyRecords(map: Record<string, unknown>): MonthlyRecords {
  const out: Record<string, unknown> = {};
  const legacy = map[LEGACY_MONTHLY_KEY];
  if (isPlainObject(legacy)) Object.assign(out, legacy);
  for (const key of monthlyStorageKeys(map)) {
    if (key === LEGACY_MONTHLY_KEY) continue;
    const v = map[key];
    if (isPlainObject(v)) Object.assign(out, v);
  }
  return out as MonthlyRecords;
}

/** 依年份切分;key 不是 YYYY-MM 開頭的略過 */
export function splitMonthlyRecordsByYear(records: MonthlyRecords): Record<string, MonthlyRecords> {
  const out: Record<string, MonthlyRecords> = {};
  for (const [month, rec] of Object.entries(records)) {
    const year = month.slice(0, 4);
    if (!/^\d{4}$/.test(year)) continue;
    (out[year] ??= {})[month] = rec;
  }
  return out;
}

/** 兩個年度切片是否相同(逐月比對參考;未修改的月份會沿用原物件) */
function sameSlice(a: MonthlyRecords | undefined, b: MonthlyRecords | undefined): boolean {
  const ak = Object.keys(a ?? {});
  const bk = Object.keys(b ?? {});
  if (ak.length !== bk.length) return false;
  return ak.every(k => a![k] === b?.[k]);
}

/**
 * 算出從 prev 更新到 next 需要寫入的年度鍵。
 * includeAll:舊鍵仍有資料時要把所有年度都寫一次,之後才能安全清空舊鍵。
 */
export function planMonthlyWrites(
  prev: MonthlyRecords,
  next: MonthlyRecords,
  includeAll = false,
): { key: string; value: MonthlyRecords }[] {
  const p = splitMonthlyRecordsByYear(prev);
  const n = splitMonthlyRecordsByYear(next);
  const years = [...new Set([...Object.keys(p), ...Object.keys(n)])].sort();
  return years
    .filter(y => includeAll || !sameSlice(p[y], n[y]))
    .map(y => ({ key: monthlyYearKey(y), value: n[y] ?? {} }));
}

/**
 * 雲端寫入流程:以目前鍵值表計算新值、只寫有變動的年度;舊鍵仍有資料時寫入全部年度,
 * 全部成功後才清空舊鍵(中途失敗時舊資料仍在,合併讀取結果不變)。
 * 回傳是否全部寫入成功。
 */
export async function persistMonthlyRecords(
  map: Record<string, unknown>,
  next: MonthlyRecords | ((prev: MonthlyRecords) => MonthlyRecords),
  setValue: (key: string, value: unknown) => Promise<boolean>,
): Promise<boolean> {
  const prev = mergeMonthlyRecords(map);
  const value = typeof next === 'function' ? next(prev) : next;
  const migrating = hasLegacyMonthlyData(map);
  const writes = planMonthlyWrites(prev, value, migrating);
  const results = await Promise.all(writes.map(w => setValue(w.key, w.value)));
  if (!results.every(Boolean)) return false;
  if (migrating) return setValue(LEGACY_MONTHLY_KEY, {});
  return true;
}
