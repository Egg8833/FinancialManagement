import type { DividendRecord } from '../types';

/**
 * 綜合所得稅累進級距(114 年度,即 2025 年所得、2026 年 5 月申報)。
 * 財政部每年依物價指數調整,新年度公告後更新這裡即可。
 */
export const TAX_BRACKET_YEAR = 114;
export const TAX_BRACKETS: { upTo: number; rate: number }[] = [
  { upTo: 610_000, rate: 0.05 },
  { upTo: 1_380_000, rate: 0.12 },
  { upTo: 2_770_000, rate: 0.2 },
  { upTo: 5_190_000, rate: 0.3 },
  { upTo: Infinity, rate: 0.4 },
];

/** 合併計稅:股利可抵減 8.5%,每戶上限 8 萬 */
export const DIVIDEND_CREDIT_RATE = 0.085;
export const DIVIDEND_CREDIT_CAP = 80_000;
/** 分開計稅:股利單一稅率 28% */
export const SEPARATE_RATE = 0.28;

/** 綜合所得淨額的應納稅額(累進) */
export function progressiveTax(netIncome: number): number {
  let tax = 0;
  let lower = 0;
  for (const { upTo, rate } of TAX_BRACKETS) {
    if (netIncome <= lower) break;
    tax += (Math.min(netIncome, upTo) - lower) * rate;
    lower = upTo;
  }
  return Math.round(tax);
}

/** 邊際稅率 */
export function marginalRate(netIncome: number): number {
  return (TAX_BRACKETS.find(b => netIncome <= b.upTo) ?? TAX_BRACKETS[TAX_BRACKETS.length - 1]).rate;
}

/**
 * 某年的國內股利(台幣計價的現金股利與股票股利;股票股利以面額計,即每股配發元數 × 股數)。
 * 美股等海外股利屬海外所得,不適用這兩種計稅方式,不計入。
 */
export function domesticDividends(records: DividendRecord[], year: number): number {
  return Math.round(records
    .filter(r => r.currency === 'TWD' && r.date.startsWith(`${year}-`))
    .reduce((s, r) => s + r.dividendPerShare * r.shares, 0));
}

export interface DividendTaxResult {
  /** 合併計稅:股利併入綜所稅後的應納稅額(扣除抵減後,可能為負數 = 退稅) */
  combinedTax: number;
  /** 合併計稅可抵減稅額 */
  credit: number;
  /** 分開計稅:其他所得累進稅 + 股利 28% */
  separateTax: number;
  better: 'combined' | 'separate';
  /** 選較好的方式可少繳 */
  saving: number;
  /** 合併計稅時,股利所適用的最高邊際稅率 */
  marginalWithDividends: number;
}

/**
 * @param otherNetIncome 股利以外的綜合所得淨額(已扣除免稅額、扣除額)
 * @param dividends 國內股利總額
 */
export function compareDividendTax(otherNetIncome: number, dividends: number): DividendTaxResult {
  const base = Math.max(0, otherNetIncome);
  const div = Math.max(0, dividends);
  const credit = Math.round(Math.min(div * DIVIDEND_CREDIT_RATE, DIVIDEND_CREDIT_CAP));
  const combinedTax = progressiveTax(base + div) - credit;
  const separateTax = progressiveTax(base) + Math.round(div * SEPARATE_RATE);
  const better = combinedTax <= separateTax ? 'combined' : 'separate';
  return {
    combinedTax, credit, separateTax, better,
    saving: Math.abs(separateTax - combinedTax),
    marginalWithDividends: marginalRate(base + div),
  };
}
