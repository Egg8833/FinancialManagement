"use client";

import { createContext, useContext, ReactNode, useMemo, useEffect, useCallback } from 'react';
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

  // 固定為當月 key，加上 useMemo 避免每次 render 重算
  const currentMonthKey = useMemo(() => monthKey(new Date()), []);

  // 一次性 migration：incomeItems/expenseItems → cashflowTemplate
  useEffect(() => {
    if (localStorage.getItem('app-cashflow-migrated-v1')) return;
    const rawIncome  = localStorage.getItem('app-income-v1');
    const rawExpense = localStorage.getItem('app-expense-v1');
    if (rawIncome || rawExpense) {
      try {
        const income  = rawIncome  ? JSON.parse(rawIncome)  : DEFAULT_INCOME;
        const expense = rawExpense ? JSON.parse(rawExpense) : DEFAULT_EXPENSE;
        setCashflowTemplate({ income, expense });
      } catch { /* fallback to default */ }
    }
    localStorage.setItem('app-cashflow-migrated-v1', '1');
  }, [setCashflowTemplate]); // 只會執行一次:完成後以 localStorage 旗標略過

  const clearCashFlowData = useCallback(() => {
    setMonthlyRecords({});
    setCashflowTemplate({ income: [], expense: [] });
    setAnnualEntries([]);
    setCustomCategories(DEFAULT_CATEGORIES);
  }, [setMonthlyRecords, setCashflowTemplate, setAnnualEntries, setCustomCategories]);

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
