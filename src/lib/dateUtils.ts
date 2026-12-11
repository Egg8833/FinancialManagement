/** 本地日期字串 YYYY-MM-DD。勿用 toISOString(那是 UTC,台灣 00:00–08:00 會變成前一天)。 */
export function localDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 把本地日期存成 ISO 時間(取當地中午),之後取前 10 碼或轉回本地日期都是同一天 */
export function localNoonIso(dateStr: string = localDateStr()): string {
  return new Date(`${dateStr}T12:00:00`).toISOString();
}

/**
 * 對 YYYY-MM-DD 字串加減月份,月底自動夾到該月最後一天(1/31 + 1 個月 = 2/28),
 * 純字串/整數運算,不受執行環境時區影響。
 */
export function addMonthsToDateStr(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12; // 0-11
  const lastDay = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const nd = Math.min(d, lastDay);
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

/** 使用者所在時區(目前只服務台灣):伺服器(UTC)排程用來決定「今天」是哪一天 */
export const APP_TIME_ZONE = 'Asia/Taipei';

/** 指定時區的日期字串 YYYY-MM-DD(伺服器在 UTC 執行時,台灣 00:00–08:00 仍要算當天) */
export function dateStrInTimeZone(date: Date = new Date(), timeZone: string = APP_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(date);
  const get = (t: string) => parts.find(p => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** 資產多久沒更新就提醒(月) */
export const STALE_ASSET_MONTHS = 3;

/**
 * 距上次更新幾個月;未滿 STALE_ASSET_MONTHS 個月或日期無法解析(例如範例資料的「剛剛」)回 null。
 */
export function staleMonths(updatedAt: string | undefined, now: Date = new Date()): number | null {
  if (!updatedAt) return null;
  const t = Date.parse(updatedAt);
  if (Number.isNaN(t)) return null;
  const months = Math.floor((now.getTime() - t) / (30.44 * 86_400_000));
  return months >= STALE_ASSET_MONTHS ? months : null;
}
