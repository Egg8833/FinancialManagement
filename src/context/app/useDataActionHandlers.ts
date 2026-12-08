"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import { useSettingsContext } from '../SettingsContext';
import { useLoanContext } from '../LoanContext';
import { useCashFlowContext } from '../CashFlowContext';
import { useStockContext } from '../StockContext';
import { useAssetContext } from '../AssetContext';
import { useBillsContext } from '../BillsContext';
import { useRepositories } from '../RepositoryContext';
import type { FinancialGoal } from '../../types';
import {
  buildDemoDataset, ASSET_CATEGORY_TEMPLATES, planLegacyDemoMigration, type DemoPersonaKey,
} from '../../lib/demoData';

type SetGoals = (v: FinancialGoal[]) => void;

/** 清除所有資料、載入/清除範例資料(一次覆蓋所有網域,讓各頁面看到同一個人設) */
export function useDataActionHandlers(setGoals: SetGoals) {
  const { setUserName, setUserEmail, setUsdToTwd } = useSettingsContext();
  const { setLoans, setStakingItems, clearLoanData } = useLoanContext();
  const { setCashflowTemplate, setMonthlyRecords, clearCashFlowData } = useCashFlowContext();
  const { setStockItems, setDividendRecords, clearStockData } = useStockContext();
  const { replaceAssets, replaceLiabilities, replaceSnapshots, clearAssetData } = useAssetContext();
  const { clearBillsData } = useBillsContext();

  const clearAllData = useCallback(() => {
    clearAssetData();
    clearCashFlowData();
    clearLoanData();
    clearStockData();
    clearBillsData();
    setGoals([]);
    // 個人資訊設定(姓名/信箱/匯率)一併回到初始預設值;
    // 若當下仍是 Google 登入狀態,姓名/信箱會被 useGoogleIdentitySync 立刻補回帳號資料,
    // 屬預期行為(登入狀態下身分本就以 Google 帳號為準,需先登出才能真正清空)。
    setUserName('');
    setUserEmail('');
    setUsdToTwd(32);
  }, [clearAssetData, clearCashFlowData, clearLoanData, clearStockData, clearBillsData, setGoals,
      setUserName, setUserEmail, setUsdToTwd]);

  const loadDemoDataset = useCallback((persona: DemoPersonaKey) => {
    const d = buildDemoDataset(persona);
    void Promise.all([
      replaceAssets(d.assets),
      replaceLiabilities(d.liabilities),
      replaceSnapshots([]),
    ]).catch(() => { /* 失敗時各 collection 已自行回滾並提示 */ });
    setStockItems(d.stocks);
    setDividendRecords([]);
    setLoans(d.loans);
    setStakingItems(d.staking);
    setCashflowTemplate(d.cashflow);
    setMonthlyRecords({});
    setGoals(d.goals);
  }, [replaceAssets, replaceLiabilities, replaceSnapshots, setStockItems, setDividendRecords,
      setLoans, setStakingItems, setCashflowTemplate, setMonthlyRecords, setGoals]);

  /** 與 clearAllData 相同但保留個人設定(姓名/信箱/匯率);keepCategories 時保留四個常用的空白資產類別 */
  const clearDemoData = useCallback((opts?: { keepCategories?: boolean }) => {
    const nextAssets = opts?.keepCategories
      ? ASSET_CATEGORY_TEMPLATES.map(t => ({ ...t, updatedAt: new Date().toISOString() }))
      : [];
    void Promise.all([
      replaceAssets(nextAssets),
      replaceLiabilities([]),
      replaceSnapshots([]),
    ]).catch(() => { /* 失敗時各 collection 已自行回滾並提示 */ });
    clearCashFlowData();
    clearLoanData();
    clearStockData();
    clearBillsData();
    setGoals([]);
  }, [replaceAssets, replaceLiabilities, replaceSnapshots, clearCashFlowData,
      clearLoanData, clearStockData, clearBillsData, setGoals]);

  return { clearAllData, loadDemoDataset, clearDemoData };
}

/** TODO(2027-03): 上線滿三個月後移除(連同 planLegacyDemoMigration)。
 *  一次性:既有訪客若仍是未修改的舊版範例,換成新版範例或修正過期日期(只在訪客模式、只跑一次) */
export function useLegacyDemoMigration(params: {
  assetsLoading: boolean;
  loadDemoDataset: (persona: DemoPersonaKey) => void;
}): void {
  const { assetsLoading, loadDemoDataset } = params;
  const { mode, sessionStatus } = useRepositories();
  const { allLoans: loans, allStakingItems: stakingItems, setLoans, setStakingItems } = useLoanContext();
  const { cashflowTemplate } = useCashFlowContext();
  const { stockItems } = useStockContext();
  const { assets, liabilities } = useAssetContext();

  const done = useRef(false);
  const migrate = useEffectEvent(() => {
    if (done.current) return;
    if (mode !== 'guest' || sessionStatus === 'loading' || assetsLoading) return;
    done.current = true;
    const FLAG = 'compass-legacy-demo-migrated-v1';
    try {
      if (localStorage.getItem(FLAG)) return;
      localStorage.setItem(FLAG, '1');
    } catch { return; }
    const plan = planLegacyDemoMigration({
      assets, liabilities, stocks: stockItems,
      loans, staking: stakingItems, cashflow: cashflowTemplate,
    });
    if (plan.kind === 'full') {
      loadDemoDataset('family');
    } else if (plan.kind === 'partial') {
      if (plan.loans) setLoans(plan.loans);
      if (plan.staking) setStakingItems(plan.staking);
    }
  });

  useEffect(() => {
    migrate();
  }, [mode, sessionStatus, assetsLoading]);
}
