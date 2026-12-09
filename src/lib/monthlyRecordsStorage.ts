import type { MonthRecord } from '../types';

/**
 * 每月收支在雲端 app_state 的儲存方式:依年份拆成多個鍵(monthlyRecords:2026 …),
 * 編輯某個月只需上傳該年度,避免整包歷史越存越大(單一值有 1MB 上限)、也降低多裝置衝突。
 */
export const MONTHLY_YEAR_PREFIX = 'monthlyRecords:';

export type MonthlyRecords = Record<string, MonthRecord>;

export const monthlyYearKey = (year: string) => `${MONTHLY_YEAR_PREFIX}${year}`;

export function isMonthlyYearKey(key: string): boolean {
  return key.startsWith(MONTHLY_YEAR_PREFIX) && /^\d{4}$/.test(key.slice(MONTHLY_YEAR_PREFIX.length));
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** 所有年度鍵,依名稱排序,供判斷是否需要重算 */
export function monthlyStorageKeys(map: Record<string, unknown>): string[] {
  return Object.keys(map).filter(isMonthlyYearKey).sort();
}

/** 合併所有年度鍵為單一 { 'YYYY-MM': MonthRecord };值形狀不驗證(伺服器端另行寬鬆驗證) */
export function mergeMonthlyRecords(map: Record<string, unknown>): MonthlyRecords {
  const out: Record<string, unknown> = {};
  for (const key of monthlyStorageKeys(map)) {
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

/** 算出從 prev 更新到 next 需要寫入的年度鍵(只寫有變動的年度) */
export function planMonthlyWrites(
  prev: MonthlyRecords,
  next: MonthlyRecords,
): { key: string; value: MonthlyRecords }[] {
  const p = splitMonthlyRecordsByYear(prev);
  const n = splitMonthlyRecordsByYear(next);
  const years = [...new Set([...Object.keys(p), ...Object.keys(n)])].sort();
  return years
    .filter(y => !sameSlice(p[y], n[y]))
    .map(y => ({ key: monthlyYearKey(y), value: n[y] ?? {} }));
}

export interface MonthlyRecordsState {
  /** 目前鍵值表(含尚未完成的樂觀更新;撞版本重新載入後為最新雲端值) */
  getMap: () => Record<string, unknown>;
  /** 見 appStateStore.updateValue:撞版本時會重新載入並再呼叫一次 updater 重算 */
  updateValue: (key: string, updater: (prev: unknown) => unknown, defaultValue: unknown) => Promise<boolean>;
}

/**
 * 雲端寫入流程:以目前鍵值表計算新值、只寫有變動的年度。回傳是否全部寫入成功。
 * 撞版本(其他裝置改過同一年度)時,以重新載入後的最新值重新套用 next,兩邊的修改都保留。
 */
export async function persistMonthlyRecords(
  state: MonthlyRecordsState,
  next: MonthlyRecords | ((prev: MonthlyRecords) => MonthlyRecords),
): Promise<boolean> {
  const apply = (prev: MonthlyRecords) => (typeof next === 'function' ? next(prev) : next);
  const prev = mergeMonthlyRecords(state.getMap());
  const writes = planMonthlyWrites(prev, apply(prev));
  const results = await Promise.all(writes.map(w => {
    let first = true;
    const year = w.key.slice(MONTHLY_YEAR_PREFIX.length);
    return state.updateValue(w.key, () => {
      if (first) { first = false; return w.value; }
      return splitMonthlyRecordsByYear(apply(mergeMonthlyRecords(state.getMap())))[year] ?? {};
    }, {});
  }));
  return results.every(Boolean);
}
