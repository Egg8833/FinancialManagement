import type { HistoryBar } from './apiClient';

type Fetcher = (symbol: string, period1: string, period2: string) => Promise<HistoryBar[] | null>;

/** 90 天內的區間一律查 90 天:持倉走勢與大盤圖、切換 1 週/1 月/3 月都共用同一次查詢 */
const MIN_FETCH_DAYS = 90;
const DAY_MS = 86_400_000;

/** today(YYYY-MM-DD)往前 days 天的日期 */
function daysBefore(today: string, days: number): string {
  return new Date(Date.parse(today) - days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * 日 K 收盤價的頁面內快取:同代號同一天,已查過(或查詢中)涵蓋所需天數的區間就直接取用。
 * 失敗的查詢不留快取,下次會重查。
 */
export function createHistoryCache(fetcher: Fetcher) {
  // 鍵:代號|今天;值:已查的天數 → 查詢結果
  const entries = new Map<string, Map<number, Promise<HistoryBar[] | null>>>();

  function load(symbol: string, days: number, today: string): Promise<HistoryBar[] | null> {
    const key = `${symbol}|${today}`;
    const byDays = entries.get(key) ?? new Map<number, Promise<HistoryBar[] | null>>();
    entries.set(key, byDays);

    const fetchDays = Math.max(days, MIN_FETCH_DAYS);
    const covering = [...byDays.keys()].filter(d => d >= fetchDays).sort((a, b) => a - b)[0];
    let request = covering === undefined ? undefined : byDays.get(covering);
    if (!request) {
      const p = fetcher(symbol, daysBefore(today, fetchDays), today).then(bars => {
        if (!bars && byDays.get(fetchDays) === p) byDays.delete(fetchDays);
        return bars;
      });
      byDays.set(fetchDays, p);
      request = p;
    }

    const from = daysBefore(today, days);
    return request.then(bars => (bars ? bars.filter(b => b.date >= from) : null));
  }

  return { load };
}
