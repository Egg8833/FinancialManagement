import { zonedMinutes } from './stockCalc';

/**
 * 報價快取的新鮮期限:依代號所屬市場是否在交易決定。
 * 盤中短(價格持續變動),收盤後、週末長(價格不動,不必一直向 Yahoo 重查)。
 * 收盤後的長期限會在下次開盤前到期(至少保留盤中期限),開盤後很快就會重新查價。
 * 未考慮國定假日:假日視為交易日,只是多查幾次,不影響正確性。
 */

/** 盤中:Yahoo 報價本身已延遲 15–20 分鐘,再多 5 分鐘快取影響不大,可大幅減少請求 */
export const OPEN_TTL_MS = 5 * 60_000;
export const CLOSED_TTL_MS = 60 * 60_000;
/** 收盤時間點的檢查間隔(決定收盤期限最多早幾分鐘到期) */
const STEP_MS = 5 * 60_000;

type Session = 'tw' | 'us' | 'fx' | 'always';

const WEEKDAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
/** Yahoo 報價延遲約 15–20 分鐘,收盤後再多算 30 分鐘才視為價格不再變動 */
const DELAY_BUFFER_MIN = 30;

function sessionOf(symbol: string): Session {
  const s = symbol.toUpperCase();
  if (s.endsWith('.TW') || s.endsWith('.TWO') || s === '^TWII') return 'tw';
  if (s.endsWith('=X')) return 'fx';
  // 無後綴 = 美股(含 BRK-B 這類代號);加密貨幣(BTC-USD)全天交易
  if (/^[A-Z0-9^]+(-[A-Z])?$/.test(s)) return 'us';
  // 其他交易所(.HK、.T…)、加密貨幣等:不判斷時段,一律用短期限
  return 'always';
}

function isActive(session: Session, now: Date): boolean {
  if (session === 'always') return true;
  if (session === 'tw') {
    const t = zonedMinutes(now, 'Asia/Taipei');
    return WEEKDAYS.has(t.weekday) && t.minutes >= 9 * 60 && t.minutes <= 13 * 60 + 30 + DELAY_BUFFER_MIN;
  }
  const ny = zonedMinutes(now, 'America/New_York');
  if (session === 'us') {
    return WEEKDAYS.has(ny.weekday) && ny.minutes >= 9 * 60 + 30 && ny.minutes <= 16 * 60 + DELAY_BUFFER_MIN;
  }
  // 外匯:紐約時間週日 17:00 開盤,週五 17:00 收盤
  if (ny.weekday === 'Sat') return false;
  if (ny.weekday === 'Sun') return ny.minutes >= 17 * 60;
  if (ny.weekday === 'Fri') return ny.minutes < 17 * 60 + DELAY_BUFFER_MIN;
  return true;
}

/** 此代號報價應快取多久(毫秒) */
export function quoteTtlMs(symbol: string, now: Date = new Date()): number {
  const session = sessionOf(symbol);
  if (isActive(session, now)) return OPEN_TTL_MS;
  // 收盤中:最長 CLOSED_TTL_MS,但在下次開盤前到期
  for (let t = STEP_MS; t < CLOSED_TTL_MS; t += STEP_MS) {
    if (isActive(session, new Date(now.getTime() + t))) return Math.max(OPEN_TTL_MS, t - STEP_MS);
  }
  return CLOSED_TTL_MS;
}
