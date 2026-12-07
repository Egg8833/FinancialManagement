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
import { computeMonthlyIncome, computeMonthlyExpense, oneTimeTotals, resolveMonthRecord } from '../../lib/cashflowCalc';
import { withDividendIncome } from '../../lib/dividendIncome';
import { monthlyPrincipalRepayment } from '../../lib/loanUtils';
import { useInterestIncome } from '../../hooks/useInterestIncome';

/** 跨網域的衍生數值:淨值、本月收支、擔保品市值、與上月差額,以及「記錄今天快照」 */
export function usePortfolioMetrics() {
  const { usdToTwd } = useSettingsContext();
  const { loans, stakingBorrowInterest, totalLoanMonthlyPayments } = useLoanContext();
  const stakingEarnIncome = useInterestIncome();
  const { monthlyRecords, currentMonthKey, cashflowTemplate, annualEntries } = useCashFlowContext();
  const { stockItems, dividendRecords, stockQuotes } = useStockContext();
  const {
    assets, snapshots, assetsLoading: assetsDomainLoading,
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, saveSnapshot,
  } = useAssetContext();
  const appState = useAppStateContext();

  // 統一雲端載入旗標:資產網域與其餘網域共用的 app_state 批次拉取是兩條獨立的請求,
  // 任一尚未完成都視為「雲端資料載入中」
  const assetsLoading = assetsDomainLoading || !appState.ready;

  const netWorth = totalAssets - totalLiabilities;

  const totalCollateralValueTWD = useMemo(() => stockItems.reduce((sum, item) => {
    const collateral = normalizeCollateralShares(item.collateralShares ?? 0, item.shares, getMarket(item.symbol));
    if (!collateral) return sum;
    // 擔保品維持率需要市價:無報價者不計(保守),不以成本代替
    const quote = stockQuotes[item.symbol];
    if (!quote) return sum;
    return sum + quote.price * collateral * toTWDRate(item.symbol, quote, usdToTwd);
  }, 0), [stockItems, stockQuotes, usdToTwd]);

  // 當月一次性收支(含股票頁自動算出的股利收入),與收支頁的本月數字一致
  const oneTime = useMemo(
    () => oneTimeTotals(withDividendIncome(annualEntries, dividendRecords, usdToTwd), currentMonthKey),
    [annualEntries, dividendRecords, usdToTwd, currentMonthKey],
  );

  // 本月尚無紀錄時沿用最近一個月(與收支頁顯示一致)
  const currentRecord = useMemo(
    () => resolveMonthRecord(monthlyRecords, currentMonthKey, cashflowTemplate),
    [monthlyRecords, currentMonthKey, cashflowTemplate],
  );

  const totalMonthlyIncome = useMemo(
    () => computeMonthlyIncome(currentRecord, cashflowTemplate, stakingEarnIncome) + oneTime.income,
    [currentRecord, cashflowTemplate, stakingEarnIncome, oneTime],
  );
  const totalMonthlyExpense = useMemo(
    () => computeMonthlyExpense(currentRecord, cashflowTemplate, stakingBorrowInterest, totalLoanMonthlyPayments) + oneTime.expense,
    [currentRecord, cashflowTemplate, stakingBorrowInterest, totalLoanMonthlyPayments, oneTime],
  );
  const monthlyNetCashFlow = totalMonthlyIncome - totalMonthlyExpense;
  // 健康分數用:還本金算回儲蓄、每月債務支出算還款負擔
  const monthlyPrincipalRepaid = useMemo(() => monthlyPrincipalRepayment(loans), [loans]);
  const monthlyDebtPayment = totalLoanMonthlyPayments + stakingBorrowInterest;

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

  /** 記錄今天的快照(含細項,供「每日資產紀錄」明細彈窗比對漲跌);沒有任何資料時不記錄 */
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
      totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots, detail,
      monthlyPrincipalRepaid, monthlyDebtPayment,
    }));
  }, [assets, combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, netWorth,
      stockItems, stockQuotes, usdToTwd, currentRecord,
      totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots, saveSnapshot,
      monthlyPrincipalRepaid, monthlyDebtPayment]);

  return {
    assetsLoading, netWorth, momDelta,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    monthlyPrincipalRepaid, monthlyDebtPayment,
    totalCollateralValueTWD, takeSnapshot,
  };
}
