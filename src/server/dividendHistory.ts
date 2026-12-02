import { yf } from './yahoo';

export type DividendEntry = { date: string; dividendPerShare: number };

/**
 * 從 Yahoo 抓除息紀錄(date 為除息日,金額已依分割調整)。
 * Yahoo 已移除 historical() 背後的 API,改用 chart() 的除息事件。
 */
export async function fetchDividendHistory(symbol: string, from: string): Promise<DividendEntry[]> {
  const { events } = await yf.chart(symbol, {
    period1: from,
    period2: new Date(),
    interval: '1d',
    events: 'div',
  });
  return (events?.dividends ?? [])
    .filter(d => typeof d.amount === 'number' && d.amount > 0)
    .map(d => ({
      date: new Date(d.date).toISOString().split('T')[0],
      dividendPerShare: d.amount,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
