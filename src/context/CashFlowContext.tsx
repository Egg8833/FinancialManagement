"use client";

import { createContext, useContext, ReactNode, useMemo, useCallback, useSyncExternalStore } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import { useMonthlyRecords } from '../hooks/useMonthlyRecords';
import { monthKey } from '../lib/utils';
import { buildDemoDataset } from '../lib/demoData';
import type { MonthRecord, CashflowTemplate, AnnualEntry, CashFlowItem } from '../types';

const DEFAULT_CATEGORIES = ['餐飲', '交通', '房租', '娛樂', '醫療', '購物', '其他'];
// 訪客首次進站的範例收支；登入帳號預設為空
const DEMO_CASHFLOW = buildDemoDataset().cashflow;
const DEFAULT_INCOME: CashFlowItem[] = DEMO_CASHFLOW.income;
const DEFAULT_EXPENSE: CashFlowItem[] = DEMO_CASHFLOW.expense;
const DEFAULT_TEMPLATE: CashflowTemplate = { income: DEFAULT_INCOME, expense: DEFAULT_EXPENSE };
const EMPTY_TEMPLATE: CashflowTemplate = { income: [], expense: [] };

/** 年度追蹤表的手動調整(只存這台裝置,見 AnnualTracker) */
export const MONTHLY_OVERRIDES_KEY = 'app-monthly-overrides-v1';

/** 分頁開著跨月時,最慢一分鐘內(或切回分頁當下)換到新的月份 */
function subscribeClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, 60_000);
  document.addEventListener('visibilitychange', onChange);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onChange); };
}
const thisMonthKey = () => monthKey(new Date());

interface CashFlowContextType {
  monthlyRecords: Record<string, MonthRecord>;
  setMonthlyRecords: (v: Record<string, MonthRecord> | ((p: Record<string, MonthRecord>) => Record<string, MonthRecord>)) => void;
  cashflowTemplate: CashflowTemplate;
  setCashflowTemplate: (v: CashflowTemplate | ((p: CashflowTemplate) => CashflowTemplate)) => void;
  annualEntries: AnnualEntry[];
  setAnnualEntries: (v: AnnualEntry[] | ((p: AnnualEntry[]) => AnnualEntry[])) => void;
  categoryBudgets: Record<string, number>;
  setCategoryBudgets: (v: Record<string, number> | ((p: Record<string, number>) => Record<string, number>)) => void;
  customCategories: string[];
  setCustomCategories: (v: string[] | ((p: string[]) => string[])) => void;
  currentMonthKey: string;
  clearCashFlowData: () => void;
}

const CashFlowContext = createContext<CashFlowContextType | undefined>(undefined);

export function useCashFlowContext() {
  const ctx = useContext(CashFlowContext);
  if (!ctx) throw new Error('useCashFlowContext must be used within a CashFlowProvider');
  return ctx;
}

export function CashFlowProvider({ children }: { children: ReactNode }) {
  // 雲端模式依年份拆鍵儲存,見 useMonthlyRecords
  const [monthlyRecords, setMonthlyRecords] = useMonthlyRecords();
  const [cashflowTemplate, setCashflowTemplate] = useSyncedState<CashflowTemplate>(
    'cashflowTemplate', DEFAULT_TEMPLATE,
    'app-cashflow-template-v1', EMPTY_TEMPLATE,
  );
  const [annualEntries, setAnnualEntries] = useSyncedState<AnnualEntry[]>('annualEntries', [], 'app-annual-v1');
  const [categoryBudgets, setCategoryBudgets] = useSyncedState<Record<string, number>>(
    'categoryBudgets', {}, 'compass-category-budgets'
  );
  const [customCategories, setCustomCategories] = useSyncedState<string[]>(
    'customCategories', DEFAULT_CATEGORIES, 'app-custom-categories-v1'
  );

  const currentMonthKey = useSyncExternalStore(subscribeClock, thisMonthKey, thisMonthKey);

  const clearCashFlowData = useCallback(() => {
    setMonthlyRecords({});
    setCashflowTemplate({ income: [], expense: [] });
    setAnnualEntries([]);
    setCustomCategories(DEFAULT_CATEGORIES);
    setCategoryBudgets({});
    try {
      localStorage.removeItem(MONTHLY_OVERRIDES_KEY);
      // 年度追蹤表若正開著,讓它重新讀取(storage 事件原本只會在其他分頁觸發)
      window.dispatchEvent(new StorageEvent('storage', { key: MONTHLY_OVERRIDES_KEY }));
    } catch { /* 瀏覽器不允許存取 localStorage 時略過 */ }
  }, [setMonthlyRecords, setCashflowTemplate, setAnnualEntries, setCustomCategories, setCategoryBudgets]);

  const value = useMemo(() => ({
    monthlyRecords, setMonthlyRecords,
    cashflowTemplate, setCashflowTemplate,
    annualEntries, setAnnualEntries,
    categoryBudgets, setCategoryBudgets,
    customCategories, setCustomCategories,
    currentMonthKey,
    clearCashFlowData,
  }), [monthlyRecords, setMonthlyRecords, cashflowTemplate, setCashflowTemplate,
      annualEntries, setAnnualEntries, categoryBudgets, setCategoryBudgets,
      customCategories, setCustomCategories, currentMonthKey, clearCashFlowData]);

  return (
    <CashFlowContext.Provider value={value}>
      {children}
    </CashFlowContext.Provider>
  );
}
