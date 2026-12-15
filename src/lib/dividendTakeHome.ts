import type { DividendRecord } from '../types';
import { progressiveTax } from './dividendTax';
import { nhiSummary } from './performanceCalc';

export interface DividendTakeHome {
  /** 當年台股現金股利 */
  cash: number;
  /** 因為股利而多繳的所得稅;負數表示股利抵減讓其他所得稅變少 */
  extraTax: number;
  /** 二代健保補充保費 */
  nhi: number;
  takeHome: number;
}

/**
 * 某年台股現金股利扣掉所得稅與補充保費後的金額。
 * @param otherNetIncome 股利以外的綜合所得淨額
 * @param tax 含股利的應納稅額(已取合併或分開計稅較省的一種)
 */
export function dividendTakeHome(
  records: DividendRecord[], year: number, otherNetIncome: number, tax: number,
): DividendTakeHome {
  const summary = nhiSummary(records, year);
  const cash = Math.round(summary.totalTWD);
  const nhi = Math.round(summary.premium);
  const extraTax = tax - progressiveTax(otherNetIncome);
  return { cash, extraTax, nhi, takeHome: cash - extraTax - nhi };
}
