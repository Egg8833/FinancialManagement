import { progressiveTax } from './dividendTax';
import { estimateIncomeTax, type IncomeTaxResult } from './incomeTax';
import { nhiPremium } from './performanceCalc';

/** 公開的股利稅費試算頁(/tools/dividend-tax)用的計算;稅額與補充保費規則沿用站內同一套 */

export type DividendToolInput = {
  /** 每次領到的股利金額(補充保費逐次判斷) */
  payments: number[];
  salary: number;
  spouseSalary: number;
  married: boolean;
  dependents: number;
  /** 所得年度(西元) */
  year: number;
};

export type DividendToolResult = {
  dividends: number;
  tax: IncomeTaxResult;
  /** 因為這些股利而多繳的所得稅(取較省的方式);負數表示反而少繳 */
  extraTax: number;
  nhi: number;
  /** 達門檻而被扣補充保費的次數 */
  nhiCount: number;
  takeHome: number;
};

export function dividendToolResult({ payments, year, ...person }: DividendToolInput): DividendToolResult | null {
  const dividends = payments.reduce((s, p) => s + p, 0);
  if (!(dividends > 0)) return null;
  const tax = estimateIncomeTax({
    ...person, dividends, interestIncome: 0, insurancePremiums: 0, mortgageInterest: 0, otherItemized: 0,
  }, year);
  const premiums = payments.map(p => Math.round(nhiPremium(p))).filter(p => p > 0);
  const nhi = premiums.reduce((s, p) => s + p, 0);
  const extraTax = tax.tax - progressiveTax(tax.netIncome);
  return { dividends, tax, extraTax, nhi, nhiCount: premiums.length, takeHome: dividends - extraTax - nhi };
}

/** 全年股利平均分成幾次領,餘數放最後一次 */
export function splitPayments(total: number, times: number): number[] {
  if (!(total > 0) || times < 1) return [];
  const each = Math.floor(total / times);
  return Array.from({ length: times }, (_, i) => (i === times - 1 ? total - each * (times - 1) : each));
}

/** 最近一年(不含一年前當天)每次除息可領的金額 */
export function lastYearPayments(
  history: { date: string; dividendPerShare: number }[], shares: number, today: string,
): number[] {
  const cutoff = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  return history.filter(d => d.date > cutoff).map(d => Math.round(d.dividendPerShare * shares));
}
