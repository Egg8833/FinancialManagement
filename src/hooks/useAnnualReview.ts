"use client";

import { useEffect, useMemo, useState } from 'react';
import { useAssetContext } from '../context/AssetContext';
import { usePortfolioSummary, useGoals } from '../context/AppContext';
import { useStockContext } from '../context/StockContext';
import { useLoanContext } from '../context/LoanContext';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useCashflowSources } from './useCashflowSources';
import { positionTWD } from '../lib/stockCalc';
import { spansRuleChange } from '../lib/healthScore';
import { resolveCurrentAmount } from '../lib/goalUtils';
import { annualDebtCost } from '../lib/annualDebtCost';
import { fetchHistoryBars } from '../lib/apiClient';
import {
  cashflowForYear, dividendsForYear, holdingsForYear, netWorthForYear, realizedForYear,
} from '../lib/annualReview';

/** 年初(或年底)收盤價:取區間內第一筆或最後一筆 */
async function fetchClose(symbol: string, from: string, to: string, pick: 'first' | 'last'): Promise<number | null> {
  const bars = await fetchHistoryBars(symbol, from, to);
  if (!bars?.length) return null;
  return (pick === 'first' ? bars[0] : bars[bars.length - 1]).close;
}

/** 持股年度表現:抓年初(過去年度另抓年底)收盤價;null 表示載入中 */
function useYearPrices(symbols: string[], year: number, thisYear: number) {
  const [prices, setPrices] = useState<{ year: number; start: Record<string, number>; end?: Record<string, number> } | null>(null);
  const symbolsKey = Array.from(new Set(symbols)).sort().join(',');
  useEffect(() => {
    if (!symbolsKey) return;
    let cancelled = false;
    const isPast = year < thisYear;
    (async () => {
      const start: Record<string, number> = {};
      const end: Record<string, number> = {};
      await Promise.all(symbolsKey.split(',').map(async sym => {
        const s = await fetchClose(sym, `${year}-01-01`, `${year}-01-20`, 'first');
        if (s) start[sym] = s;
        if (isPast) {
          const e = await fetchClose(sym, `${year}-12-10`, `${year}-12-31`, 'last');
          if (e) end[sym] = e;
        }
      }));
      if (!cancelled) setPrices({ year, start, end: isPast ? end : undefined });
    })();
    return () => { cancelled = true; };
  }, [symbolsKey, year, thisYear]);
  return prices && prices.year === year ? prices : null;
}

/** 年度回顧頁所需的全部年度資料 */
export function useAnnualReview(year: number, today: string) {
  const { usdToTwd } = useSettingsContext();
  const { snapshots, assets } = useAssetContext();
  const { netWorth } = usePortfolioSummary();
  const { goals } = useGoals();
  const { stockItems, stockQuotes, dividendRecords, soldStocks } = useStockContext();
  const { allPledgeItems, allLoans } = useLoanContext();
  const { annualEntries } = useCashFlowContext();
  const cashflowSources = useCashflowSources();
  const thisYear = Number(today.slice(0, 4));

  const firstYear = useMemo(() => {
    const years = [
      ...snapshots.map(s => Number(s.date.slice(0, 4))),
      ...annualEntries.map(e => e.year),
      ...dividendRecords.map(r => Number(r.date.slice(0, 4))),
    ].filter(Number.isFinite);
    return Math.min(thisYear, ...years);
  }, [snapshots, annualEntries, dividendRecords, thisYear]);

  const nw = useMemo(() => netWorthForYear(snapshots, year, { currentNetWorth: netWorth, today }), [snapshots, year, netWorth, today]);
  const cf = useMemo(() => cashflowForYear({ year, today, sources: cashflowSources }), [year, today, cashflowSources]);
  const div = useMemo(() => dividendsForYear(dividendRecords, year, usdToTwd), [dividendRecords, year, usdToTwd]);
  const realized = useMemo(() => realizedForYear(soldStocks, year, usdToTwd), [soldStocks, year, usdToTwd]);

  // 借款利息:今年用「截至今天」,與已除息的股利同一基準;往年用全年
  const interest = useMemo(() => {
    const c = annualDebtCost(allPledgeItems, allLoans, year, today);
    const isNow = year === thisYear;
    const pledge = isNow ? c.pledgeInterestToDate : c.pledgeInterest;
    const loan = isNow ? c.loanInterestToDate : c.loanInterest;
    return { pledge, loan, total: pledge + loan, any: c.pledge.length + c.loans.length > 0 };
  }, [allPledgeItems, allLoans, year, today, thisYear]);

  const prices = useYearPrices(stockItems.map(s => s.symbol), year, thisYear);
  const holdings = useMemo(() => (prices
    ? holdingsForYear({ stocks: stockItems, quotes: stockQuotes, startPrices: prices.start, endPrices: prices.end, year, usdToTwd })
    : null), [prices, year, stockItems, stockQuotes, usdToTwd]);
  const winners = useMemo(() => holdings?.filter(h => h.pct > 0).slice(0, 3) ?? [], [holdings]);
  const losers = useMemo(() => (holdings ? [...holdings].reverse().filter(h => h.pct < 0).slice(0, 3) : []), [holdings]);

  const healthChange = useMemo(() => {
    const inYear = snapshots.filter(s => s.date.startsWith(String(year)) && typeof s.healthScore === 'number')
      .sort((a, b) => a.date.localeCompare(b.date));
    if (inYear.length < 2) return null;
    return {
      from: inYear[0].healthScore!, to: inYear[inYear.length - 1].healthScore!,
      rulesChanged: spansRuleChange(inYear.map(s => s.date)),
    };
  }, [snapshots, year]);

  const goalStats = useMemo(() => {
    const stockValues: Record<string, number> = {};
    for (const it of stockItems) stockValues[it.id] = positionTWD(it, stockQuotes[it.symbol], usdToTwd).valueTWD;
    const done = goals.filter(g => g.targetAmount > 0 && resolveCurrentAmount(g, assets, stockValues, netWorth) >= g.targetAmount);
    return { total: goals.length, done };
  }, [goals, assets, stockItems, stockQuotes, usdToTwd, netWorth]);

  return { firstYear, nw, cf, div, realized, interest, holdings, winners, losers, healthChange, goalStats };
}
