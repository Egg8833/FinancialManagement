import { describe, it, expect } from 'vitest';
import { quoteTtlMs, OPEN_TTL_MS, CLOSED_TTL_MS } from './quoteFreshness';

const MIN = 60_000;
// 2026-12-01 為週二(美東為標準時間 EST,UTC-5)
const at = (iso: string) => new Date(iso);

describe('quoteTtlMs', () => {
  it('台股盤中用短期限', () => {
    expect(quoteTtlMs('2330.TW', at('2026-12-01T02:00:00Z'))).toBe(OPEN_TTL_MS); // 台北 10:00
  });

  it('台股收盤後 30 分鐘內仍視為盤中(Yahoo 延遲)', () => {
    expect(quoteTtlMs('2330.TW', at('2026-12-01T05:50:00Z'))).toBe(OPEN_TTL_MS); // 台北 13:50
  });

  it('台股收盤後用長期限', () => {
    expect(quoteTtlMs('0050.TW', at('2026-12-01T08:00:00Z'))).toBe(CLOSED_TTL_MS); // 台北 16:00
    expect(quoteTtlMs('6488.TWO', at('2026-12-05T02:00:00Z'))).toBe(CLOSED_TTL_MS); // 週六
  });

  it('接近開盤時,長期限在開盤前到期', () => {
    // 台北 08:40 → 09:00 開盤,期限不超過 20 分鐘
    const ttl = quoteTtlMs('2330.TW', at('2026-12-01T00:40:00Z'));
    expect(ttl).toBeGreaterThanOrEqual(OPEN_TTL_MS);
    expect(ttl).toBeLessThanOrEqual(20 * MIN);
  });

  it('台股加權指數跟台股同時段', () => {
    expect(quoteTtlMs('^TWII', at('2026-12-01T02:00:00Z'))).toBe(OPEN_TTL_MS); // 台北 10:00
    expect(quoteTtlMs('^TWII', at('2026-12-01T15:00:00Z'))).toBe(CLOSED_TTL_MS); // 台北 23:00
  });

  it('美股依紐約時間判斷', () => {
    expect(quoteTtlMs('AAPL', at('2026-12-01T15:00:00Z'))).toBe(OPEN_TTL_MS); // 紐約 10:00
    expect(quoteTtlMs('BRK-B', at('2026-12-01T15:00:00Z'))).toBe(OPEN_TTL_MS);
    expect(quoteTtlMs('AAPL', at('2026-12-01T02:00:00Z'))).toBe(CLOSED_TTL_MS); // 紐約前一天 21:00
  });

  it('外匯平日全天交易、週末休市', () => {
    expect(quoteTtlMs('USDTWD=X', at('2026-12-01T08:00:00Z'))).toBe(OPEN_TTL_MS);
    expect(quoteTtlMs('USDTWD=X', at('2026-12-05T12:00:00Z'))).toBe(CLOSED_TTL_MS); // 週六
  });

  it('加密貨幣與其他交易所一律用短期限', () => {
    expect(quoteTtlMs('BTC-USD', at('2026-12-05T12:00:00Z'))).toBe(OPEN_TTL_MS);
    expect(quoteTtlMs('0700.HK', at('2026-12-05T12:00:00Z'))).toBe(OPEN_TTL_MS);
  });
});
