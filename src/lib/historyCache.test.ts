import { describe, it, expect, vi } from 'vitest';
import { createHistoryCache } from './historyCache';

const TODAY = '2026-12-12';
/** 假的 /api/history:回傳 period1 到 period2 間每 10 天一筆 */
function fakeFetcher() {
  return vi.fn(async (symbol: string, p1: string, p2: string) => {
    const out: { date: string; close: number }[] = [];
    for (let t = Date.parse(p1); t <= Date.parse(p2); t += 10 * 86_400_000) {
      out.push({ date: new Date(t).toISOString().slice(0, 10), close: 1 });
    }
    return symbol === 'BAD' ? null : out;
  });
}

describe('createHistoryCache', () => {
  it('90 天內的區間共用同一次查詢,並只回傳要求的天數', async () => {
    const fetcher = fakeFetcher();
    const cache = createHistoryCache(fetcher);
    const [m1, m3] = await Promise.all([cache.load('2330.TW', 30, TODAY), cache.load('2330.TW', 90, TODAY)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('2330.TW', '2026-09-13', TODAY);
    expect(m1!.every(b => b.date >= '2026-11-12')).toBe(true);
    expect(m3!.length).toBeGreaterThan(m1!.length);
  });

  it('已查過較長區間:較短區間直接取用,不再查詢', async () => {
    const fetcher = fakeFetcher();
    const cache = createHistoryCache(fetcher);
    await cache.load('0050.TW', 365, TODAY);
    const m6 = await cache.load('0050.TW', 180, TODAY);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(m6!.every(b => b.date >= '2026-06-15')).toBe(true);
  });

  it('不同代號、不同日期分開查', async () => {
    const fetcher = fakeFetcher();
    const cache = createHistoryCache(fetcher);
    await cache.load('A', 30, TODAY);
    await cache.load('B', 30, TODAY);
    await cache.load('A', 30, '2026-12-13');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('查詢失敗回傳 null 且不留快取,下次會重查', async () => {
    const fetcher = fakeFetcher();
    const cache = createHistoryCache(fetcher);
    expect(await cache.load('BAD', 30, TODAY)).toBeNull();
    expect(await cache.load('BAD', 30, TODAY)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
