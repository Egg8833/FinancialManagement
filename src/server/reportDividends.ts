import { buildDividendOutlook, type DividendOutlook } from '../lib/dividendOutlook';
import type { UpcomingDividendData } from './upcomingDividendSource';
import type { UserReportResult } from './reportEngine';

export type GetUpcomingDividendData = (symbols: string[]) => Promise<UpcomingDividendData>;

/**
 * 報表、除息提醒用的股利概況。查外部除息資料失敗時回 undefined(報表照寄,只是少了股利區塊)。
 */
export async function computeDividendOutlook(
  result: Pick<UserReportResult, 'dividendInput'>,
  getData: GetUpcomingDividendData | undefined,
  today: string,
): Promise<DividendOutlook | undefined> {
  const input = result.dividendInput;
  if (!getData || (input.stocks.length === 0 && input.records.length === 0)) return undefined;
  try {
    const data = input.stocks.length > 0
      ? await getData(input.stocks.map(s => s.symbol))
      : { announced: {}, history: {} };
    return buildDividendOutlook({ ...input, data, today });
  } catch (e) {
    console.error('[dividend-outlook] failed:', e instanceof Error ? e.message : 'unknown');
    return undefined;
  }
}
