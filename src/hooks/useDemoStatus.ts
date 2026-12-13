"use client";

import { useMemo } from 'react';
import { useAssetContext } from '../context/AssetContext';
import { useStockContext } from '../context/StockContext';
import { useLoanContext } from '../context/LoanContext';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useBillsContext } from '../context/BillsContext';
import { useGoals } from '../context/AppContext';
import { countDemoAndOwn } from '../lib/demoCleanup';

/**
 * 範例項目與自己的項目各有幾筆。
 * isPureDemo:全部都是範例(顯示範例說明);hasLeftoverDemo:自己的資料裡還混著範例項目;
 * noOwnData:沒有任何自己的資料(全新或只有範例),才適合跳歡迎視窗、讓人選範例情境。
 */
export function useDemoStatus() {
  const { assets, liabilities } = useAssetContext();
  const { stockItems } = useStockContext();
  const { allLoans, allPledgeItems } = useLoanContext();
  const { cashflowTemplate } = useCashFlowContext();
  const { insurancePolicies, creditCards } = useBillsContext();
  const { goals } = useGoals();
  return useMemo(() => {
    const { demo, own } = countDemoAndOwn({
      assets, liabilities, stocks: stockItems, loans: allLoans, pledges: allPledgeItems,
      cashflow: cashflowTemplate, goals, policies: insurancePolicies, creditCards,
    });
    return { demo, own, isPureDemo: demo > 0 && own === 0, hasLeftoverDemo: demo > 0 && own > 0, noOwnData: own === 0 };
  }, [assets, liabilities, stockItems, allLoans, allPledgeItems, cashflowTemplate, goals, insurancePolicies, creditCards]);
}
