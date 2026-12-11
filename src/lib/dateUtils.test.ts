import { describe, it, expect } from 'vitest';
import { localDateStr, addMonthsToDateStr, dateStrInTimeZone, localNoonIso } from './dateUtils';

describe('localDateStr', () => {
  it('使用本地日期而非 UTC(台灣清晨 7 點仍是當天)', () => {
    // 本地時間 2026-03-10 07:00;在 UTC+8 時 toISOString 會是 03-09
    const d = new Date(2026, 2, 10, 7, 0, 0);
    expect(localDateStr(d)).toBe('2026-03-10');
  });

  it('月、日補零', () => {
    expect(localDateStr(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
});

describe('addMonthsToDateStr', () => {
  it('一般日期加一個月', () => {
    expect(addMonthsToDateStr('2026-01-15', 1)).toBe('2026-02-15');
  });

  it('月底不溢位到下下個月(1/31 + 1 個月 = 2/28)', () => {
    expect(addMonthsToDateStr('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsToDateStr('2028-01-31', 1)).toBe('2028-02-29'); // 閏年
    expect(addMonthsToDateStr('2026-08-31', 1)).toBe('2026-09-30');
  });

  it('跨年與減月', () => {
    expect(addMonthsToDateStr('2026-12-10', 1)).toBe('2027-01-10');
    expect(addMonthsToDateStr('2026-01-10', -1)).toBe('2025-12-10');
    expect(addMonthsToDateStr('2026-03-31', -1)).toBe('2026-02-28');
  });

  it('不受執行環境時區影響(純字串運算)', () => {
    expect(addMonthsToDateStr('2026-05-01', 1)).toBe('2026-06-01');
  });
});

describe('dateStrInTimeZone', () => {
  it('UTC 前一天 16:00 之後在台灣已是隔天', () => {
    expect(dateStrInTimeZone(new Date('2026-12-01T16:30:00Z'))).toBe('2026-12-02');
    expect(dateStrInTimeZone(new Date('2026-12-01T15:59:00Z'))).toBe('2026-12-01');
  });
  it('跨年', () => {
    expect(dateStrInTimeZone(new Date('2026-12-31T17:00:00Z'))).toBe('2027-01-01');
  });
});

describe('staleMonths', () => {
  it('滿 3 個月才回傳月數;無法解析回 null', async () => {
    const { staleMonths } = await import('./dateUtils');
    const now = new Date('2026-12-07T00:00:00Z');
    expect(staleMonths('2026-10-01T00:00:00Z', now)).toBeNull();
    expect(staleMonths('2026-08-01T00:00:00Z', now)).toBe(4);
    expect(staleMonths('剛剛', now)).toBeNull();
    expect(staleMonths(undefined, now)).toBeNull();
  });
});

describe('localNoonIso', () => {
  it('轉回本地日期仍是同一天(不會因 UTC 變成前一天)', () => {
    expect(localDateStr(new Date(localNoonIso('2026-12-11')))).toBe('2026-12-11');
    expect(localNoonIso('2026-12-11').slice(0, 10)).toBe('2026-12-11');
  });
});
