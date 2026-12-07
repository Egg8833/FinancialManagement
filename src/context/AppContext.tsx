"use client";

/**
 * 跨網域的組合層。各網域狀態請直接用對應的 hook(只在該網域變動時重新渲染):
 *   useSettingsContext / useStockContext / useLoanContext / useCashFlowContext / useAssetContext
 * 本檔只提供需要跨網域計算或操作的部分,並拆成三個小 context,避免任一網域變動就讓全站重新渲染:
 *   usePortfolioSummary — 淨值、月收支、擔保品市值等衍生數值與載入旗標
 *   useGoals            — 財務目標
 *   useDataActions      — 清除資料、載入/清除範例(參考穩定)
 */

import { createContext, useContext, ReactNode, useMemo, useCallback, useEffect, useEffectEvent, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useSyncedState } from '../hooks/useSyncedState';
import type { FinancialGoal } from '../types';
import { useStockContext } from './StockContext';
import { useSettingsContext, SettingsProvider } from './SettingsContext';
import { useLoanContext, LoanProvider } from './LoanContext';
import { useCashFlowContext, CashFlowProvider } from './CashFlowContext';
import { useAssetContext, AssetProvider } from './AssetContext';
import { useRepositories } from './RepositoryContext';
import { useAppStateContext } from './AppStateContext';
import { buildSnapshot } from '../lib/snapshotUtils';
import { buildSnapshotDetail } from '../lib/snapshotDetail';
import { getMarket, normalizeCollateralShares } from '../lib/stockUtils';
import { toTWDRate, totalStockValueTWD as calcTotalStockValueTWD } from '../lib/stockCalc';
import { buildDemoDataset, ASSET_CATEGORY_TEMPLATES, planLegacyDemoMigration, type DemoPersonaKey } from '../lib/demoData';
import { computeMonthlyIncome, computeMonthlyExpense, oneTimeTotals, resolveMonthRecord } from '../lib/cashflowCalc';
import { withDividendIncome } from '../lib/dividendIncome';
import { localDateStr } from '../lib/dateUtils';
import { isBorrow } from '../lib/stakingType';

// 訪客首次進站的範例目標；登入帳號預設為空
const DEMO_GOALS: FinancialGoal[] = buildDemoDataset().goals;
const EMPTY_GOALS: FinancialGoal[] = [];

const STORAGE_SCHEMA_VERSION = 1;

// ─── Context 定義 ────────────────────────────────────────────────────────────

interface PortfolioSummary {
  /** 雲端資料載入中:資產網域或 app_state 任一尚未載入完成(訪客模式首次 render 後恆 false) */
  assetsLoading: boolean;
  netWorth: number;
  /** 與上月最後一筆快照的淨值差;資料不足時為 null */
  momDelta: number | null;
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  /** 質押擔保品市值(TWD) */
  totalCollateralValueTWD: number;
  takeSnapshot: () => void;
}

interface GoalsContextType {
  goals: FinancialGoal[];
  setGoals: (g: FinancialGoal[] | ((prev: FinancialGoal[]) => FinancialGoal[])) => void;
}

interface DataActions {
  clearAllData: () => void;
  /** 以指定人設覆蓋資產、負債、股票、貸款、質押、收支與目標（範例體驗用） */
  loadDemoDataset: (persona: DemoPersonaKey) => void;
  /** 清除範例資料（不動個人設定）；keepCategories 時保留四個常用的空白資產類別 */
  clearDemoData: (opts?: { keepCategories?: boolean }) => void;
}

const SummaryContext = createContext<PortfolioSummary | undefined>(undefined);
const GoalsContext = createContext<GoalsContextType | undefined>(undefined);
const DataActionsContext = createContext<DataActions | undefined>(undefined);

function useRequired<T>(ctx: T | undefined, name: string): T {
  if (!ctx) throw new Error(`${name} must be used within an AppProvider`);
  return ctx;
}

export function usePortfolioSummary() {
  return useRequired(useContext(SummaryContext), 'usePortfolioSummary');
}

export function useGoals() {
  return useRequired(useContext(GoalsContext), 'useGoals');
}

export function useDataActions() {
  return useRequired(useContext(DataActionsContext), 'useDataActions');
}

// ─── AppContextBridge ────────────────────────────────────────────────────────
// 位於 AssetProvider 之內,才能取用 useAssetContext()

function AppContextBridge({ children }: { children: ReactNode }) {
  const {
    userName, userEmail, setUserName, setUserEmail, setUsdToTwd, usdToTwd,
  } = useSettingsContext();
  const {
    allLoans: loans, allStakingItems: stakingItems, setLoans, setStakingItems, clearLoanData,
    stakingEarnIncome, stakingBorrowInterest, totalLoanMonthlyPayments,
  } = useLoanContext();
  const {
    monthlyRecords, currentMonthKey, cashflowTemplate, annualEntries,
    setCashflowTemplate, setMonthlyRecords, clearCashFlowData,
  } = useCashFlowContext();
  const {
    stockItems, setStockItems, dividendRecords, setDividendRecords, stockQuotes, lastUpdated, clearStockData,
  } = useStockContext();
  const {
    assets, liabilities, snapshots, assetsLoading: assetsDomainLoading,
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities,
    saveSnapshot, replaceAssets, replaceLiabilities, replaceSnapshots, clearAssetData,
  } = useAssetContext();
  const { sessionStatus, mode } = useRepositories();
  const appState = useAppStateContext();
  // 統一雲端載入旗標：資產網域（assetsDomainLoading）與其餘網域共用的
  // app_state 批次拉取（appState.ready）是兩條獨立的網路請求，任一尚未完成
  // 都視為「雲端資料載入中」。
  const assetsLoading = assetsDomainLoading || !appState.ready;

  const [goals, setGoals] = useSyncedState<FinancialGoal[]>('goals', DEMO_GOALS, 'app-goals-v1', EMPTY_GOALS);

  const netWorth = totalAssets - totalLiabilities;

  const totalCollateralValueTWD = useMemo(() => {
    return stockItems.reduce((sum, item) => {
      const collateral = normalizeCollateralShares(item.collateralShares ?? 0, item.shares, getMarket(item.symbol));
      if (!collateral) return sum;
      // 擔保品維持率需要市價:無報價者不計(保守),不以成本代替
      const quote = stockQuotes[item.symbol];
      if (!quote) return sum;
      return sum + quote.price * collateral * toTWDRate(item.symbol, quote, usdToTwd);
    }, 0);
  }, [stockItems, stockQuotes, usdToTwd]);

  // 跨 domain 計算,呼叫 src/lib/cashflowCalc.ts 的共用純函式
  // 當月一次性收支(含股票頁自動算出的股利收入),與收支頁的本月數字一致
  const oneTime = useMemo(
    () => oneTimeTotals(withDividendIncome(annualEntries, dividendRecords, usdToTwd), currentMonthKey),
    [annualEntries, dividendRecords, usdToTwd, currentMonthKey]
  );

  // 本月尚無紀錄時沿用最近一個月(與收支頁顯示一致)
  const currentRecord = useMemo(
    () => resolveMonthRecord(monthlyRecords, currentMonthKey, cashflowTemplate),
    [monthlyRecords, currentMonthKey, cashflowTemplate]
  );

  const totalMonthlyIncome = useMemo(
    () => computeMonthlyIncome(currentRecord, cashflowTemplate, stakingEarnIncome) + oneTime.income,
    [currentRecord, cashflowTemplate, stakingEarnIncome, oneTime]
  );

  const totalMonthlyExpense = useMemo(
    () => computeMonthlyExpense(currentRecord, cashflowTemplate, stakingBorrowInterest, totalLoanMonthlyPayments) + oneTime.expense,
    [currentRecord, cashflowTemplate, stakingBorrowInterest, totalLoanMonthlyPayments, oneTime]
  );

  const monthlyNetCashFlow = totalMonthlyIncome - totalMonthlyExpense;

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

  // 快照細項:每個資產/負債項目、個股市值、當月支出,供「每日資產紀錄」明細彈窗比對漲跌
  const makeDetail = useCallback(() => buildSnapshotDetail({
    combinedAssets, combinedLiabilities,
    stocks: stockItems, quotes: stockQuotes, usdToTwd,
    expenseItems: currentRecord.expense,
    totalMonthlyIncome, totalMonthlyExpense,
  }), [combinedAssets, combinedLiabilities, stockItems, stockQuotes, usdToTwd,
      currentRecord, totalMonthlyIncome, totalMonthlyExpense]);

  const takeSnapshot = useCallback(() => {
    if (totalAssets === 0 && netWorth === 0) return;
    const snap = buildSnapshot({
      assets, combinedAssets, totalAssets, totalLiabilities, netWorth,
      totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots,
      detail: makeDetail(),
    });
    saveSnapshot(snap);
  }, [assets, combinedAssets, totalAssets, totalLiabilities, netWorth,
      totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots, saveSnapshot, makeDetail]);

  // 登入 Google 後，姓名/Email 全站一律以 Google 帳號為準（不依賴使用者是否造訪過設定頁）；
  // 登出後 Google 帶入的資料不留存——還原成登入前本機 localStorage 原有的值（沒有就清空）
  const { data: session } = useSession();
  const prevSessionStatusRef = useRef(sessionStatus);
  const preLoginNameRef = useRef<string | null>(null);
  const preLoginEmailRef = useRef<string | null>(null);
  useEffect(() => {
    const prevSessionStatus = prevSessionStatusRef.current;
    prevSessionStatusRef.current = sessionStatus;

    if (sessionStatus === 'authenticated' && session) {
      // 只在「這次登入」第一次同步前記錄本機原有值，之後的重跑（因 userName 已被同步而觸發）不再覆蓋
      if (preLoginNameRef.current === null) preLoginNameRef.current = userName;
      if (preLoginEmailRef.current === null) preLoginEmailRef.current = userEmail;

      const googleName = session.user?.name ?? '';
      const googleEmail = session.user?.email ?? '';
      if (googleName && googleName !== userName) setUserName(googleName);
      if (googleEmail && googleEmail !== userEmail) setUserEmail(googleEmail);
      return;
    }

    if (prevSessionStatus === 'authenticated' && sessionStatus === 'unauthenticated') {
      setUserName(preLoginNameRef.current ?? '');
      setUserEmail(preLoginEmailRef.current ?? '');
      preLoginNameRef.current = null;
      preLoginEmailRef.current = null;
    }
  }, [sessionStatus, session, userName, userEmail, setUserName, setUserEmail]);

  // Auto daily snapshot:只在報價更新、總額變動或載入完成時檢查;其餘值讀最新的
  const autoSnapshot = useEffectEvent(() => {
    if (sessionStatus === 'loading') return;
    if (assetsLoading) return;
    if (stockItems.length > 0 && !lastUpdated) return;
    const today = localDateStr();
    const last = snapshots[snapshots.length - 1];
    if (last?.date === today) return;
    if (totalAssets === 0 && netWorth === 0) return;
    const snap = buildSnapshot({
      assets, combinedAssets, totalAssets, totalLiabilities, netWorth,
      totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots,
      detail: makeDetail(),
    });
    saveSnapshot(snap);
  });
  useEffect(() => {
    autoSnapshot();
  }, [lastUpdated, totalAssets, totalLiabilities, netWorth, assetsLoading, sessionStatus]);

  const clearAllData = useCallback(() => {
    clearAssetData();
    clearCashFlowData();
    clearLoanData();
    clearStockData();
    setGoals([]);
    // 個人資訊設定（姓名／信箱／匯率）一併回到初始預設值；
    // 若當下仍是 Google 登入狀態，這三個欄位會被全域同步 effect 立刻補回帳號資料，
    // 屬預期行為（登入狀態下身分本就以 Google 帳號為準，需先登出才能真正清空）。
    setUserName('');
    setUserEmail('');
    setUsdToTwd(32);
  }, [clearAssetData, clearCashFlowData, clearLoanData, clearStockData, setGoals,
      setUserName, setUserEmail, setUsdToTwd]);

  // 範例資料：一次覆蓋所有網域，讓各頁面看到同一個人設、彼此數字對得起來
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

  // 清除範例：與 clearAllData 相同但保留個人設定（姓名／信箱／匯率）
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
    setGoals([]);
  }, [replaceAssets, replaceLiabilities, replaceSnapshots, clearCashFlowData,
      clearLoanData, clearStockData, setGoals]);

  // 一次性：既有訪客若仍是未修改的舊版範例，換成新版範例或修正過期日期（只在訪客模式、只跑一次）
  const legacyMigrationDone = useRef(false);
  const migrateLegacyDemo = useEffectEvent(() => {
    if (legacyMigrationDone.current) return;
    if (mode !== 'guest' || sessionStatus === 'loading' || assetsLoading) return;
    legacyMigrationDone.current = true;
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
    migrateLegacyDemo();
  }, [mode, sessionStatus, assetsLoading]);

  // Schema version migration（runs once on mount）
  useEffect(() => {
    const stored = localStorage.getItem('app-schema-version');
    const version = stored ? parseInt(stored) : 0;
    if (version < STORAGE_SCHEMA_VERSION) {
      localStorage.setItem('app-schema-version', String(STORAGE_SCHEMA_VERSION));
    }
  }, []);

  const summary = useMemo<PortfolioSummary>(() => ({
    assetsLoading, netWorth, momDelta,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    totalCollateralValueTWD, takeSnapshot,
  }), [assetsLoading, netWorth, momDelta, totalMonthlyIncome, totalMonthlyExpense,
      monthlyNetCashFlow, totalCollateralValueTWD, takeSnapshot]);

  const goalsValue = useMemo(() => ({ goals, setGoals }), [goals, setGoals]);

  const actions = useMemo<DataActions>(
    () => ({ clearAllData, loadDemoDataset, clearDemoData }),
    [clearAllData, loadDemoDataset, clearDemoData],
  );

  return (
    <DataActionsContext.Provider value={actions}>
      <GoalsContext.Provider value={goalsValue}>
        <SummaryContext.Provider value={summary}>
          {children}
        </SummaryContext.Provider>
      </GoalsContext.Provider>
    </DataActionsContext.Provider>
  );
}

// ─── AppProviderInner ────────────────────────────────────────────────────────

function AppProviderInner({ children }: { children: ReactNode }) {
  const { usdToTwd } = useSettingsContext();
  const { loans, stakingItems, stakingEarnTotal } = useLoanContext();
  const { stockItems, stockQuotes } = useStockContext();

  // 跨 domain 計算（需要 stockQuotes + usdToTwd + stakingItems）
  const totalStockValueTWD = useMemo(
    () => calcTotalStockValueTWD(stockItems, stockQuotes, usdToTwd),
    [stockItems, stockQuotes, usdToTwd],
  );

  const borrowItems = useMemo(
    () => stakingItems.filter(i => isBorrow(i)),
    [stakingItems]
  );

  return (
    <AssetProvider
      stakingEarnTotal={stakingEarnTotal}
      totalStockValueTWD={totalStockValueTWD}
      borrowItems={borrowItems}
      loans={loans}
    >
      <AppContextBridge>{children}</AppContextBridge>
    </AssetProvider>
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <LoanProvider>
        <CashFlowProvider>
          <AppProviderInner>{children}</AppProviderInner>
        </CashFlowProvider>
      </LoanProvider>
    </SettingsProvider>
  );
}
