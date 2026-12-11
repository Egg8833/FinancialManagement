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
import {
  buildDemoDataset, isDemoId, ASSET_CATEGORY_TEMPLATES, type DemoPersonaKey,
} from '../../lib/demoData';

type SetGoals = (v: FinancialGoal[]) => void;

/** 清除所有資料、載入/清除範例資料(一次覆蓋所有網域,讓各頁面看到同一個人設) */
export function useDataActionHandlers(setGoals: SetGoals, syncing: boolean) {
  const { setUserName, setUserEmail, setFxRates, setFxUpdatedAt } = useSettingsContext();
  const { setLoans, setPledgeItems, clearLoanData } = useLoanContext();
  const { setCashflowTemplate, setMonthlyRecords, clearCashFlowData } = useCashFlowContext();
  const { setStockItems, setDividendRecords, clearStockData } = useStockContext();
  const { resetAssetData } = useAssetContext();
  const { setInsurancePolicies, setCreditCards, clearBillsData } = useBillsContext();
  const { toast } = useToast();

  /**
   * 資產、負債換成功後才換其他網域,最後清快照;資產換失敗時其他資料不動,不會只清掉一半。
   * 雲端資料尚未確認時其他網域的寫入會被拒絕,因此直接不執行。
   */
  const resetAll = useCallback((
    data: { assets: AssetCategory[]; liabilities: LiabilityItem[] },
    resetOthers: () => void,
    failMessage: string,
  ) => {
    if (syncing) {
      toast('雲端資料尚未載入完成，請稍後再試', 'error');
      return;
    }
    void resetAssetData(data, resetOthers).catch(() => toast(failMessage, 'error'));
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

  /** 與 clearAllData 相同但保留個人設定(姓名/信箱/匯率);keepCategories 時保留四個常用的空白資產類別 */
  const clearDemoData = useCallback((opts?: { keepCategories?: boolean }) => {
    const nextAssets = opts?.keepCategories
      ? ASSET_CATEGORY_TEMPLATES.map(t => ({ ...t, updatedAt: new Date().toISOString() }))
      : [];
    resetAll({ assets: nextAssets, liabilities: [] }, () => {
      clearCashFlowData();
      clearLoanData();
      clearStockData();
      clearBillsData();
      setGoals([]);
    }, '清除失敗，請稍後再試');
  }, [resetAll, clearCashFlowData, clearLoanData, clearStockData, clearBillsData, setGoals]);

  return { clearAllData, loadDemoDataset, clearDemoData };
}
