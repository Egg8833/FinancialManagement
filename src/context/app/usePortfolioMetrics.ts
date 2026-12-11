"use client";

import { useCallback, useMemo } from 'react';
import { useSettingsContext } from '../SettingsContext';
import { useLoanContext } from '../LoanContext';
import { useCashFlowContext } from '../CashFlowContext';
import { useStockContext } from '../StockContext';
import { useAssetContext } from '../AssetContext';
import { useAppStateContext } from '../AppStateContext';
import { buildSnapshot } from '../../lib/snapshotUtils';
import { buildSnapshotDetail } from '../../lib/snapshotDetail';
import { getMarket, normalizeCollateralShares } from '../../lib/stockUtils';
import { toTWDRate } from '../../lib/stockCalc';
import { computeMonthCashflow, computeAverageMonthlyCashflow } from '../../lib/cashflowCalc';
import { monthlyPrincipalRepayment } from '../../lib/loanUtils';
import { useCashflowSources } from '../../hooks/useCashflowSources';
import { toMarketSnapshot } from '../../lib/marketIndex';

/** 跨網域的衍生數值:淨值、本月收支、擔保品市值、與上月差額,以及「記錄今天快照」 */
export function usePortfolioMetrics() {
  const { usdToTwd } = useSettingsContext();
  const { loans, pledgeMonthlyInterest, totalLoanMonthlyPayments } = useLoanContext();
  const { currentMonthKey } = useCashFlowContext();
  const { stockItems, stockQuotes, marketQuotes } = useStockContext();
  const cashflowSources = useCashflowSources();
  const {
    assets, snapshots, assetsReady, assetsDisplayable,
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, saveSnapshot,
  } = useAssetContext();
  const appState = useAppStateContext();

  // 統一雲端載入旗標:資產網域與其餘網域共用的 app_state 批次拉取是兩條獨立的請求,
  // 任一尚未完成(或載入失敗)都視為「雲端資料尚未確認」(syncing);有副作用的動作(自動快照、匯率、提醒彈窗…)要等它。
  // 兩邊都有上次的本機快取時可以先顯示,所以畫面用的 assetsLoading 為 false。
  // 載入失敗時也不顯示數字:少了一份資料算出的淨資產是錯的(已另外提示重新整理,回到分頁時也會自動重試)。
  const syncing = !assetsReady || !appState.ready;
  const assetsLoading = syncing && !(assetsDisplayable && (appState.ready || appState.cached));

  const netWorth = totalAssets - totalLiabilities;

  const totalCollateralValueTWD = useMemo(() => stockItems.reduce((sum, item) => {
    const collateral = normalizeCollateralShares(item.collateralShares ?? 0, item.shares, getMarket(item.symbol));
    if (!collateral) return sum;
    // 擔保品維持率需要市價:無報價者不計(保守),不以成本代替
    const quote = stockQuotes[item.symbol];
    if (!quote) return sum;
    return sum + quote.price * collateral * toTWDRate(item.symbol, quote, usdToTwd);
  }, 0), [stockItems, stockQuotes, usdToTwd]);

  // 本月收支:與收支頁同一個函式(本月尚無紀錄時沿用最近一個月)
  const monthCf = useMemo(() => computeMonthCashflow(cashflowSources, currentMonthKey), [cashflowSources, currentMonthKey]);
  const currentRecord = monthCf.record;
  const totalMonthlyIncome = monthCf.income;
  const totalMonthlyExpense = monthCf.expense;
  // 平均每月收支(健康分數、FIRE、目標試算用):保費平攤、一次性取近 12 個月平均
  const avgMonthly = useMemo(() => computeAverageMonthlyCashflow(cashflowSources, currentMonthKey), [cashflowSources, currentMonthKey]);
  const monthlyNetCashFlow = totalMonthlyIncome - totalMonthlyExpense;
  // 健康分數用:還本金算回儲蓄、每月債務支出算還款負擔
  const monthlyPrincipalRepaid = useMemo(() => monthlyPrincipalRepayment(loans), [loans]);
  const monthlyDebtPayment = totalLoanMonthlyPayments + pledgeMonthlyInterest;

  const momDelta = useMemo(() => {
    if (snapshots.length < 2) return null;
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();
    const lastMonthSnap = [...snapshots].reverse().find(s => {
      const d = new Date(s.date);
      if (thisMonth === 0) return d.getFullYear() === thisYear - 1 && d.getMonth() === 11;
      return d.getFullYear() === thisYear && d.getMonth() === thisMonth - 1;
    });
    if (!lastMonthSnap) return null;
    return netWorth - lastMonthSnap.netWorth;
  }, [snapshots, netWorth]);

  /** 記錄今天的快照(含細項與當天大盤指數,供「每日資產紀錄」明細彈窗比對漲跌);沒有任何資料時不記錄 */
  const takeSnapshot = useCallback(() => {
    if (totalAssets === 0 && netWorth === 0) return;
    const detail = buildSnapshotDetail({
      combinedAssets, combinedLiabilities,
      stocks: stockItems, quotes: stockQuotes, usdToTwd,
      expenseItems: currentRecord.expense,
      totalMonthlyIncome, totalMonthlyExpense,
    });
    saveSnapshot(buildSnapshot({
      assets, combinedAssets, totalAssets, totalLiabilities, netWorth,
      totalMonthlyIncome: avgMonthly.income, totalMonthlyExpense: avgMonthly.expense,
      monthlyNetCashFlow: avgMonthly.net, snapshots, detail,
      monthlyPrincipalRepaid, monthlyDebtPayment,
      market: toMarketSnapshot(marketQuotes),
    }));
  }, [assets, combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, netWorth,
      stockItems, stockQuotes, marketQuotes, usdToTwd, currentRecord,
      totalMonthlyIncome, totalMonthlyExpense, snapshots, saveSnapshot,
      monthlyPrincipalRepaid, monthlyDebtPayment, avgMonthly]);

  return {
    assetsLoading, syncing, netWorth, momDelta,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    monthlyPrincipalRepaid, monthlyDebtPayment,
    avgMonthlyIncome: avgMonthly.income, avgMonthlyExpense: avgMonthly.expense, avgMonthlyNetCashFlow: avgMonthly.net,
    totalCollateralValueTWD, takeSnapshot,
  };
}
