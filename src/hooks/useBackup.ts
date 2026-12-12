"use client";

import { useSession } from 'next-auth/react';
import { useAssetContext } from '../context/AssetContext';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useLoanContext } from '../context/LoanContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useStockContext } from '../context/StockContext';
import { useGoals, usePortfolioSummary } from '../context/AppContext';
import { useBillsContext } from '../context/BillsContext';
import { buildBackup, applyBackup, type ApplyBackupSetters, type ApplyBackupResult, type BuildBackupInput } from '../lib/backup';
import { localDateStr } from '../lib/dateUtils';
import { useRepositories } from '../context/RepositoryContext';
import type { AssetSnapshot } from '../types';
import { apiTry } from '../lib/apiClient';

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
  // 雲端資料確認前,畫面上可能是上次的快取:匯出會存到舊資料,匯入則會被拒絕
  const { syncing } = usePortfolioSummary();

  /** 雲端模式的快照列表只有摘要,備份時另外取完整資料(含細項);失敗則退回摘要 */
  const loadFullSnapshots = async (): Promise<AssetSnapshot[]> => {
    if (mode !== 'cloud') return asset.snapshots;
    const body = await apiTry<{ items: { data: AssetSnapshot }[] }>('/api/user/snapshots', { query: { full: 1 } });
    return body ? body.items.map(r => r.data) : asset.snapshots;
  };

  /** 下載備份檔並記錄備份時間;tag 加在檔名裡,用來分辨「還原前」自動留存的備份 */
  const exportBackup = async (tag = '') => {
    const snapshots = await loadFullSnapshots();
    // Required:備份新增欄位時這裡沒接上就編譯失敗,不會默默漏備份
    const input: Required<BuildBackupInput> = {
      assets: asset.assets,
      liabilities: asset.liabilities,
      snapshots,
      stakingItems: loan.allPledgeItems,
      loans: loan.allLoans,
      stockItems: stock.stockItems,
      soldStocks: stock.soldStocks,
      monthlyRecords: cash.monthlyRecords,
      cashflowTemplate: cash.cashflowTemplate,
      annualEntries: cash.annualEntries,
      borrowingLimits: loan.borrowingLimits,
      customCategories: cash.customCategories,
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
    };
    const data = buildBackup(input);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compass-backup-${tag}${localDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    settings.setLastExportDate(new Date().toISOString());
  };

  /**
   * 套用已解析的備份物件(套用前自動下載一份目前的資料)。overrides 可包裝個別 setter(例如設定頁要同步更新輸入框)。
   * 登入 Google 時姓名/信箱以帳號為準,不被備份覆寫。
   */
  const importBackup = async (
    data: Record<string, unknown>,
    overrides: Partial<ApplyBackupSetters> = {},
  ): Promise<ApplyBackupResult> => {
    // 還原會覆蓋全部資料:先把目前的資料存成檔案,選錯檔案時還救得回來
    await exportBackup('還原前-');
    // Required:可選的 setter 漏接時還原會默默略過該欄位,這裡強制全部接上
    const setters: Required<ApplyBackupSetters> = {
      replaceAssets: asset.replaceAssets,
      replaceLiabilities: asset.replaceLiabilities,
      replaceSnapshots: asset.replaceSnapshots,
      setPledgeItems: loan.setPledgeItems,
      setLoans: loan.setLoans,
      setStockItems: stock.setStockItems,
      setSoldStocks: stock.setSoldStocks,
      setMonthlyRecords: cash.setMonthlyRecords,
      setCashflowTemplate: cash.setCashflowTemplate,
      setAnnualEntries: cash.setAnnualEntries,
      setBorrowingLimits: loan.setBorrowingLimits,
      setCustomCategories: cash.setCustomCategories,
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
    };
    return applyBackup(data, { ...setters, ...overrides }, { allowIdentityOverride: !isGoogleLinked });
  };

  return { exportBackup, importBackup, ready: !syncing };
}
