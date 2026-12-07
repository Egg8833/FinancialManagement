"use client";

import { useSession } from 'next-auth/react';
import { useAssetContext } from '../context/AssetContext';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useLoanContext } from '../context/LoanContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useStockContext } from '../context/StockContext';
import { useGoals } from '../context/AppContext';
import { useBillsContext } from '../context/BillsContext';
import { buildBackup, applyBackup, type ApplyBackupSetters, type ApplyBackupResult } from '../lib/backup';
import { localDateStr } from '../lib/dateUtils';
import { useRepositories } from '../context/RepositoryContext';
import type { AssetSnapshot } from '../types';

/**
 * JSON 備份的匯出/匯入(設定頁、右上角資料管理、備份提醒橫幅共用),
 * 確保三個入口的備份內容一致且包含所有使用者資料。
 */
export function useBackup() {
  const settings = useSettingsContext();
  const stock = useStockContext();
  const loan = useLoanContext();
  const cash = useCashFlowContext();
  const asset = useAssetContext();
  const { goals, setGoals } = useGoals();
  const bills = useBillsContext();
  const { status } = useSession();
  const { mode } = useRepositories();
  const isGoogleLinked = status === 'authenticated';

  /** 雲端模式的快照列表只有摘要,備份時另外取完整資料(含細項);失敗則退回摘要 */
  const loadFullSnapshots = async (): Promise<AssetSnapshot[]> => {
    if (mode !== 'cloud') return asset.snapshots;
    try {
      const res = await fetch('/api/user/snapshots?full=1');
      if (!res.ok) return asset.snapshots;
      const body = await res.json() as { items: { data: AssetSnapshot }[] };
      return body.items.map(r => r.data);
    } catch {
      return asset.snapshots;
    }
  };

  /** 下載備份檔並記錄備份時間 */
  const exportBackup = async () => {
    const snapshots = await loadFullSnapshots();
    const data = buildBackup({
      assets: asset.assets,
      liabilities: asset.liabilities,
      snapshots,
      stakingItems: loan.allStakingItems,
      loans: loan.allLoans,
      stockItems: stock.stockItems,
      soldStocks: stock.soldStocks,
      monthlyRecords: cash.monthlyRecords,
      cashflowTemplate: cash.cashflowTemplate,
      annualEntries: cash.annualEntries,
      borrowingLimits: loan.borrowingLimits,
      customCategories: cash.customCategories,
      netWorthGoal: settings.netWorthGoal,
      usdToTwd: settings.usdToTwd,
      userName: settings.userName,
      userEmail: settings.userEmail,
      goals,
      dividendRecords: stock.dividendRecords,
      categoryBudgets: cash.categoryBudgets,
      fireSettings: settings.fireSettings,
      lifeEvents: settings.lifeEvents,
      reportSchedule: settings.reportSchedule,
      dividendReminder: settings.dividendReminder,
      priceAlertEmail: settings.priceAlertEmail,
      creditCards: bills.creditCards,
      insurancePolicies: bills.insurancePolicies,
      billReminder: bills.billReminder,
      fxRates: settings.fxRates,
      fxAutoUpdate: settings.fxAutoUpdate,
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compass-backup-${localDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    settings.setLastExportDate(new Date().toISOString());
  };

  /**
   * 套用已解析的備份物件。overrides 可包裝個別 setter(例如設定頁要同步更新輸入框)。
   * 登入 Google 時姓名/信箱以帳號為準,不被備份覆寫。
   */
  const importBackup = (
    data: Record<string, unknown>,
    overrides: Partial<ApplyBackupSetters> = {},
  ): Promise<ApplyBackupResult> => applyBackup(data, {
    replaceAssets: asset.replaceAssets,
    replaceLiabilities: asset.replaceLiabilities,
    replaceSnapshots: asset.replaceSnapshots,
    setStakingItems: loan.setStakingItems,
    setLoans: loan.setLoans,
    setStockItems: stock.setStockItems,
    setSoldStocks: stock.setSoldStocks,
    setMonthlyRecords: cash.setMonthlyRecords,
    setCashflowTemplate: cash.setCashflowTemplate,
    setAnnualEntries: cash.setAnnualEntries,
    setBorrowingLimits: loan.setBorrowingLimits,
    setCustomCategories: cash.setCustomCategories,
    setNetWorthGoal: settings.setNetWorthGoal,
    setUsdToTwd: settings.setUsdToTwd,
    setUserName: settings.setUserName,
    setUserEmail: settings.setUserEmail,
    setGoals,
    setDividendRecords: stock.setDividendRecords,
    setCategoryBudgets: cash.setCategoryBudgets,
    setFireSettings: settings.setFireSettings,
    setLifeEvents: settings.setLifeEvents,
    setReportSchedule: settings.setReportSchedule,
    setDividendReminder: settings.setDividendReminder,
    setPriceAlertEmail: settings.setPriceAlertEmail,
    setCreditCards: bills.setCreditCards,
    setInsurancePolicies: bills.setInsurancePolicies,
    setBillReminder: bills.setBillReminder,
    setFxRates: settings.setFxRates,
    setFxAutoUpdate: settings.setFxAutoUpdate,
    ...overrides,
  }, { allowIdentityOverride: !isGoogleLinked });

  return { exportBackup, importBackup };
}
