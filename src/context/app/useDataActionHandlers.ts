"use client";

import { useCallback } from 'react';
import { useSettingsContext } from '../SettingsContext';
import { useLoanContext } from '../LoanContext';
import { useCashFlowContext } from '../CashFlowContext';
import { useStockContext } from '../StockContext';
import { useAssetContext } from '../AssetContext';
import { useBillsContext } from '../BillsContext';
import { useToast } from '../ToastContext';
import type { AssetCategory, FinancialGoal, LiabilityItem } from '../../types';
import { buildDemoDataset, isDemoId, type DemoPersonaKey } from '../../lib/demoData';
import { countDemoAndOwn, stripDemoItems, stripDemoMonthlyRecords } from '../../lib/demoCleanup';

type SetGoals = (v: FinancialGoal[]) => void;

/** 清除所有資料、載入/清除範例資料(一次覆蓋所有網域,讓各頁面看到同一個人設) */
export function useDataActionHandlers(goals: FinancialGoal[], setGoals: SetGoals, syncing: boolean) {
  const { setUserName, setUserEmail, setFxRates, setFxUpdatedAt } = useSettingsContext();
  const { allLoans, allPledgeItems, setLoans, setPledgeItems, clearLoanData } = useLoanContext();
  const { cashflowTemplate, setCashflowTemplate, setMonthlyRecords, clearCashFlowData } = useCashFlowContext();
  const { stockItems, soldStocks, setStockItems, setDividendRecords, clearStockData } = useStockContext();
  const { assets, liabilities, resetAssetData } = useAssetContext();
  const { insurancePolicies, creditCards, setInsurancePolicies, setCreditCards, clearBillsData } = useBillsContext();
  const { toast } = useToast();

  /**
   * 資產、負債換成功後才換其他網域,最後清快照;資產換失敗時其他資料不動,不會只清掉一半。
   * 雲端資料尚未確認時其他網域的寫入會被拒絕,因此直接不執行。
   */
  const resetAll = useCallback((
    data: { assets: AssetCategory[]; liabilities: LiabilityItem[] },
    resetOthers: () => void,
    failMessage: string,
    opts?: { keepSnapshots?: boolean },
  ) => {
    if (syncing) {
      toast('雲端資料尚未載入完成，請稍後再試', 'error');
      return;
    }
    void resetAssetData(data, resetOthers, opts).catch(() => toast(failMessage, 'error'));
  }, [syncing, resetAssetData, toast]);

  const clearAllData = useCallback(() => {
    resetAll({ assets: [], liabilities: [] }, () => {
      clearCashFlowData();
      clearLoanData();
      clearStockData();
      clearBillsData();
      setGoals([]);
      // 個人資訊設定(姓名/信箱/匯率)一併回到初始預設值;
      // 登入 Google 時畫面仍顯示帳號的姓名與信箱(身分以帳號為準,見 SettingsContext)。
      setUserName('');
      setUserEmail('');
      // 匯率清空(美元回到預設值),並讓每日自動更新今天重新抓一次
      setFxRates({});
      setFxUpdatedAt('');
    }, '清除失敗，請稍後再試');
  }, [resetAll, clearCashFlowData, clearLoanData, clearStockData, clearBillsData, setGoals,
      setUserName, setUserEmail, setFxRates, setFxUpdatedAt]);

  const loadDemoDataset = useCallback((persona: DemoPersonaKey) => {
    const d = buildDemoDataset(persona);
    resetAll({ assets: d.assets, liabilities: d.liabilities }, () => {
      setStockItems(d.stocks);
      setDividendRecords([]);
      setLoans(d.loans);
      setPledgeItems(d.pledges);
      setCashflowTemplate(d.cashflow);
      setMonthlyRecords({});
      setGoals(d.goals);
      // 保單與信用卡只有範例會換掉;已經填了自己的就保留
      setInsurancePolicies(prev => (prev.every(p => isDemoId(p.id)) ? d.policies : prev));
      setCreditCards(prev => (prev.every(c => isDemoId(c.id)) ? d.creditCards : prev));
    }, '載入範例失敗，請稍後再試');
  }, [resetAll, setStockItems, setDividendRecords,
      setLoans, setPledgeItems, setCashflowTemplate, setMonthlyRecords, setGoals,
      setInsurancePolicies, setCreditCards]);

  /**
   * 只移除範例項目,自己新增的資料一律保留(使用者常從範例開始、改幾筆再加自己的)。
   * keepCategories 時保留四個常用資產類別。還有自己的資料時保留快照(淨值歷史)。
   */
  const clearDemoData = useCallback((opts?: { keepCategories?: boolean }) => {
    const current = {
      assets, liabilities, stocks: stockItems, loans: allLoans, pledges: allPledgeItems,
      cashflow: cashflowTemplate, goals, policies: insurancePolicies, creditCards,
    };
    const hasOwn = countDemoAndOwn(current).own > 0;
    const next = stripDemoItems(current, { keepCategories: !!opts?.keepCategories });
    // 範例股票的自動股利紀錄一併移除;自己持股的保留(下次同步會重算)
    const heldSymbols = new Set([...next.stocks, ...soldStocks].map(s => s.symbol));
    resetAll({ assets: next.assets, liabilities: next.liabilities }, () => {
      setStockItems(next.stocks);
      setDividendRecords(prev => prev.filter(r => r.source === 'manual' || heldSymbols.has(r.symbol)));
      setLoans(next.loans);
      setPledgeItems(next.pledges);
      setCashflowTemplate(next.cashflow);
      setMonthlyRecords(prev => stripDemoMonthlyRecords(prev));
      setGoals(next.goals);
      setInsurancePolicies(next.policies);
      setCreditCards(next.creditCards);
    }, '清除失敗，請稍後再試', { keepSnapshots: hasOwn });
  }, [assets, liabilities, stockItems, soldStocks, allLoans, allPledgeItems, cashflowTemplate, goals,
      insurancePolicies, creditCards, resetAll, setStockItems, setDividendRecords, setLoans, setPledgeItems,
      setCashflowTemplate, setMonthlyRecords, setGoals, setInsurancePolicies, setCreditCards]);

  return { clearAllData, loadDemoDataset, clearDemoData };
}
