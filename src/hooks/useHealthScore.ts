"use client";

import { useMemo } from 'react';
import { usePortfolioSummary } from '../context/AppContext';
import { useAssetContext } from '../context/AssetContext';
import { useStockContext } from '../context/StockContext';
import { calculateHealthScore } from '../lib/healthScore';
import { useQuotesPending } from './useQuotesPending';

/**
 * 財務健康分數:總覽卡片與健康頁共用同一份計算,同一時間兩邊分數一定相同。
 * 用平均每月收支(保費平攤、一次性取近 12 個月平均);投資市值隨即時股價變動,
 * quotesUpdatedAt 給畫面標示「股價更新於 HH:MM」,讓人知道分數為何會小幅變動。
 */
export function useHealthScore() {
  const { totalAssets, totalLiabilities, assets, combinedAssets, snapshots } = useAssetContext();
  const {
    avgMonthlyIncome: totalMonthlyIncome, avgMonthlyExpense: totalMonthlyExpense, avgMonthlyNetCashFlow: monthlyNetCashFlow,
    monthlyPrincipalRepaid, monthlyDebtPayment, topStock, assetsLoading,
  } = usePortfolioSummary();
  const { stockItems, lastUpdated } = useStockContext();
  const quotesPending = useQuotesPending();

  const liquidAssets = assets.find(c => c.id === 'liquid')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
  const investmentAssets = combinedAssets.find(c => c.id === 'investment')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;

  const result = useMemo(() => calculateHealthScore({
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    totalAssets, totalLiabilities, liquidAssets, investmentAssets, snapshots,
    monthlyPrincipalRepaid, monthlyDebtPayment, topStock,
  }), [totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, totalAssets, totalLiabilities, liquidAssets,
    investmentAssets, snapshots, monthlyPrincipalRepaid, monthlyDebtPayment, topStock]);

  return {
    result, snapshots,
    // 第一次報價回來前市值以成本計,分數先不顯示
    assetsLoading: assetsLoading || quotesPending,
    inputs: {
      totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, monthlyPrincipalRepaid,
      totalAssets, totalLiabilities, liquidAssets, investmentAssets, topStock,
    },
    quotesUpdatedAt: stockItems.length > 0 ? lastUpdated : '',
  };
}
