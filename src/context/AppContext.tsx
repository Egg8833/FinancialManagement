"use client";

/**
 * 跨網域的組合層。各網域狀態請直接用對應的 hook(只在該網域變動時重新渲染):
 *   useSettingsContext / useStockContext / useLoanContext / useCashFlowContext / useAssetContext
 * 本檔只負責組合(實作在 ./app/ 底下各 hook),並拆成三個小 context,避免任一網域變動就讓全站重新渲染:
 *   usePortfolioSummary — 淨值、月收支、擔保品市值等衍生數值與載入旗標
 *   useGoals            — 財務目標
 *   useDataActions      — 清除資料、載入/清除範例(參考穩定)
 */

import { createContext, useContext, ReactNode, useMemo } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import type { FinancialGoal } from '../types';
import { useStockContext } from './StockContext';
import { useSettingsContext, SettingsProvider } from './SettingsContext';
import { useLoanContext, LoanProvider } from './LoanContext';
import { CashFlowProvider } from './CashFlowContext';
import { AssetProvider } from './AssetContext';
import { BillsProvider } from './BillsContext';
import { totalStockValueTWD as calcTotalStockValueTWD } from '../lib/stockCalc';
import { buildDemoDataset, type DemoPersonaKey } from '../lib/demoData';
import { usePortfolioMetrics } from './app/usePortfolioMetrics';
import { useDataActionHandlers } from './app/useDataActionHandlers';
import { useGoogleIdentitySync } from './app/useGoogleIdentitySync';
import { useAutoDailySnapshot } from './app/useAutoDailySnapshot';
import { useFxAutoUpdate } from './app/useFxAutoUpdate';
import { useLegacyUsdMigration } from './app/useLegacyUsdMigration';

// 訪客首次進站的範例目標；登入帳號預設為空
const DEMO_GOALS: FinancialGoal[] = buildDemoDataset().goals;
const EMPTY_GOALS: FinancialGoal[] = [];

// ─── Context 定義 ────────────────────────────────────────────────────────────

interface PortfolioSummary {
  /** 還沒有資料可顯示:雲端資料載入中且沒有本機快取(訪客模式首次 render 後恆 false) */
  assetsLoading: boolean;
  /** 雲端資料尚未經伺服器確認(可能正顯示上次的本機快取);有副作用的動作要等它變 false */
  syncing: boolean;
  netWorth: number;
  /** 與上月最後一筆快照的淨值差;資料不足時為 null */
  momDelta: number | null;
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  /** 平均每月收支(保費平攤、一次性取近 12 個月平均):健康分數、FIRE、目標試算用 */
  avgMonthlyIncome: number;
  avgMonthlyExpense: number;
  avgMonthlyNetCashFlow: number;
  /** 每月貸款還款中的本金部分(健康分數算回儲蓄) */
  monthlyPrincipalRepaid: number;
  /** 每月債務支出:貸款月付 + 質押利息(健康分數算還款負擔) */
  monthlyDebtPayment: number;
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
  const [goals, setGoals] = useSyncedState<FinancialGoal[]>('goals', DEMO_GOALS, 'app-goals-v1', EMPTY_GOALS);

  const {
    assetsLoading, syncing, netWorth, momDelta,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    monthlyPrincipalRepaid, monthlyDebtPayment,
    avgMonthlyIncome, avgMonthlyExpense, avgMonthlyNetCashFlow,
    totalCollateralValueTWD, takeSnapshot,
  } = usePortfolioMetrics();
  const { clearAllData, loadDemoDataset, clearDemoData } = useDataActionHandlers(setGoals);

  useGoogleIdentitySync();
  useAutoDailySnapshot({ syncing, netWorth, takeSnapshot });
  useLegacyUsdMigration(syncing);
  useFxAutoUpdate(syncing);

  const summary = useMemo<PortfolioSummary>(() => ({
    assetsLoading, syncing, netWorth, momDelta,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    monthlyPrincipalRepaid, monthlyDebtPayment,
    avgMonthlyIncome, avgMonthlyExpense, avgMonthlyNetCashFlow,
    totalCollateralValueTWD, takeSnapshot,
  }), [assetsLoading, syncing, netWorth, momDelta, totalMonthlyIncome, totalMonthlyExpense,
      monthlyNetCashFlow, monthlyPrincipalRepaid, monthlyDebtPayment,
      avgMonthlyIncome, avgMonthlyExpense, avgMonthlyNetCashFlow, totalCollateralValueTWD, takeSnapshot]);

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
  const { loans, pledgeItems } = useLoanContext();
  const { stockItems, stockQuotes } = useStockContext();

  // 跨 domain 計算（需要 stockQuotes + usdToTwd + pledgeItems）
  const totalStockValueTWD = useMemo(
    () => calcTotalStockValueTWD(stockItems, stockQuotes, usdToTwd),
    [stockItems, stockQuotes, usdToTwd],
  );

  return (
    <AssetProvider
      totalStockValueTWD={totalStockValueTWD}
      borrowItems={pledgeItems}
      loans={loans}
    >
      <AppContextBridge>{children}</AppContextBridge>
    </AssetProvider>
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <BillsProvider>
        <LoanProvider>
          <CashFlowProvider>
            <AppProviderInner>{children}</AppProviderInner>
          </CashFlowProvider>
        </LoanProvider>
      </BillsProvider>
    </SettingsProvider>
  );
}
