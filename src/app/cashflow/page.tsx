"use client";

import { useState, useMemo, useEffect } from 'react';
import { useCashFlowContext } from '../../context/CashFlowContext';
import { useInterestIncome } from '../../hooks/useInterestIncome';
import { useLoanContext } from '../../context/LoanContext';
import { useSettingsContext } from '../../context/SettingsContext';
import type { CashFlowItem, AnnualEntryCategory, MonthRecord } from '../../types';
import { formatCurrency as _fmt, monthKey } from '../../lib/utils';
import { AnnualTracker } from '../../components/AnnualTracker';
import { useToast } from '../../context/ToastContext';
import { removeById, restoreInto } from '../../lib/undo';
import dynamic from 'next/dynamic';
import { ChartSkeleton } from '../../components/ui/Skeleton';
import { CashflowPageHeader } from '../../components/cashflow/CashflowPageHeader';
import { CashflowFilterBar } from '../../components/cashflow/CashflowFilterBar';
import { CashflowKPICards } from '../../components/cashflow/CashflowKPICards';
import { FixedItemsSection } from '../../components/cashflow/FixedItemsSection';
import { OneTimeEntriesSection } from '../../components/cashflow/OneTimeEntriesSection';
import { useIncomeEntries } from '../../hooks/useIncomeEntries';
import { ONE_TIME_INCOME_CATEGORIES, resolveMonthRecord } from '../../lib/cashflowCalc';
import { useAppStateContext } from '../../context/AppStateContext';

// 圖表(recharts)延後載入,縮小首次載入的 JS
const CategoryAnalysisTab = dynamic(
  () => import('../../components/cashflow/CategoryAnalysisTab').then(m => ({ default: m.CategoryAnalysisTab })),
  { loading: () => <ChartSkeleton height="h-64" />, ssr: false }
);
const MonthTrendChart = dynamic(
  () => import('../../components/cashflow/MonthTrendChart').then(m => ({ default: m.MonthTrendChart })),
  { loading: () => <ChartSkeleton height="h-56" />, ssr: false }
);

// ─── Constants ────────────────────────────────────────────────────────────────

const INCOME_ENTRY_KEYS = ONE_TIME_INCOME_CATEGORIES;

/** 沿用來的項目換成該月專屬、固定的 id(同一月份每次 render 都相同,編輯/刪除才能對上) */
function withMonthIds(rec: MonthRecord, key: string): MonthRecord {
  return {
    income: rec.income.map((item, i) => ({ ...item, id: `${key}-inc-${i}` })),
    expense: rec.expense.map((item, i) => ({ ...item, id: `${key}-exp-${i}` })),
  };
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function CashFlowPage() {
  const { showValues } = useSettingsContext();
  // 質押利息、貸款月付直接用 LoanContext 的值,與首頁、Email 報表同一套計算
  const {
    stakingBorrowInterest: stakingBorrowCost, totalLoanMonthlyPayments: totalLoanPayments,
  } = useLoanContext();
  // 利息收入:資產項目年利率 + 舊版生息資產
  const stakingEarnIncome = useInterestIncome();
  const {
    monthlyRecords, setMonthlyRecords, cashflowTemplate, annualEntries, setAnnualEntries,
    customCategories, setCustomCategories, currentMonthKey,
  } = useCashFlowContext();
  // 雲端資料載入完成前不自動建立本月紀錄(寫入會被拒絕,且會誤判為「沒有紀錄」)
  const { ready: stateReady } = useAppStateContext();

  const [viewDate, setViewDate] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const selectedYear  = viewDate.year;
  const selectedMonth = viewDate.month;
  const viewKey = `${viewDate.year}-${String(viewDate.month).padStart(2, '0')}`;
  const storedRecord = monthlyRecords[viewKey];
  const isFutureMonth = viewKey > currentMonthKey;
  // 沒有紀錄的月份:沿用最近一個有紀錄的月份(id 依月份固定產生,編輯時才寫入)
  const viewRecord = useMemo(
    () => storedRecord ?? withMonthIds(resolveMonthRecord(monthlyRecords, viewKey, cashflowTemplate), viewKey),
    [storedRecord, monthlyRecords, viewKey, cashflowTemplate],
  );
  const incomeItems  = viewRecord.income;
  const expenseItems = viewRecord.expense;

  const setViewIncome = (fn: (prev: CashFlowItem[]) => CashFlowItem[]) => {
    setMonthlyRecords(prev => ({
      ...prev,
      [viewKey]: { income: fn(viewRecord.income), expense: viewRecord.expense },
    }));
  };
  const setViewExpense = (fn: (prev: CashFlowItem[]) => CashFlowItem[]) => {
    setMonthlyRecords(prev => ({
      ...prev,
      [viewKey]: { income: viewRecord.income, expense: fn(viewRecord.expense) },
    }));
  };
  const [activeTab, setActiveTab] = useState<'flow' | 'category' | 'annual'>('flow');
  const [isAddingIncome, setIsAddingIncome] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [isAddingOneTimeIncome, setIsAddingOneTimeIncome] = useState(false);
  const [isAddingOneTimeExpense, setIsAddingOneTimeExpense] = useState(false);

  // Filter state for the flow tab
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterKeyword, setFilterKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');

  const formatCurrency = (amount: number) => _fmt(amount, showValues);
  const { toast, undoToast } = useToast();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedKeyword(filterKeyword), 200);
    return () => clearTimeout(t);
  }, [filterKeyword]);

  // 本月與過去月份沒有紀錄時,自動以沿用的項目建立紀錄;未來月份只顯示預估,不寫入
  const shouldSeed = stateReady && !storedRecord && !isFutureMonth
    && (viewRecord.income.length > 0 || viewRecord.expense.length > 0);
  useEffect(() => {
    if (!shouldSeed) return;
    setMonthlyRecords(prev => (prev[viewKey] ? prev : { ...prev, [viewKey]: viewRecord }));
    toast('已沿用上月收支項目建立本月紀錄，可直接編輯實際金額');
  }, [shouldSeed, viewKey, viewRecord, setMonthlyRecords, toast]);

  // Month navigation — compound state avoids stale-closure bugs at year boundaries
  const prevMonth = () => setViewDate(({ year, month }) =>
    month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
  );
  const nextMonth = () => setViewDate(({ year, month }) =>
    month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }
  );

  // 一次性收支 + 股票頁自動算出的股利收入
  const incomeEntries = useIncomeEntries();
  // This month's one-time entries
  const monthEntries = useMemo(() =>
    incomeEntries.filter(e => e.year === selectedYear && e.month === selectedMonth),
    [incomeEntries, selectedYear, selectedMonth]
  );
  const monthOneTimeIncome  = useMemo(() => monthEntries.filter(e => INCOME_ENTRY_KEYS.has(e.category)), [monthEntries]);
  const monthOneTimeExpense = useMemo(() => monthEntries.filter(e => !INCOME_ENTRY_KEYS.has(e.category)), [monthEntries]);
  const monthOneTimeIncomeTotal  = useMemo(() => monthOneTimeIncome.reduce((s, e) => s + e.amount, 0),  [monthOneTimeIncome]);
  const monthOneTimeExpenseTotal = useMemo(() => monthOneTimeExpense.reduce((s, e) => s + e.amount, 0), [monthOneTimeExpense]);

  // KPI for selected month
  const viewBaseIncome  = incomeItems.reduce((s, i) => s + i.amount, 0) + Math.round(stakingEarnIncome);
  const viewBaseExpense = expenseItems.reduce((s, i) => s + i.amount, 0) + Math.round(stakingBorrowCost) + totalLoanPayments;
  const monthTotalIncome  = viewBaseIncome  + monthOneTimeIncomeTotal;
  const monthTotalExpense = viewBaseExpense + monthOneTimeExpenseTotal;
  const monthNet          = monthTotalIncome - monthTotalExpense;

  // Fixed item handlers
  const handleAddFixedIncome = (name: string, amount: number, customCategory?: string) => {
    setViewIncome(prev => [...prev, { id: `${viewKey}-inc-${Date.now()}`, name, amount, category: 'General', isRecurring: true, customCategory }]);
    setIsAddingIncome(false);
  };
  const handleAddFixedExpense = (name: string, amount: number, customCategory?: string) => {
    setViewExpense(prev => [...prev, { id: `${viewKey}-exp-${Date.now()}`, name, amount, category: 'General', isRecurring: true, customCategory }]);
    setIsAddingExpense(false);
  };
  const handleDeleteFixedItem = (type: 'income' | 'expense', id: string) => {
    const { removed, index } = removeById(viewRecord[type], id);
    if (!removed) return;
    if (type === 'income') setViewIncome(prev => prev.filter(i => i.id !== id));
    else setViewExpense(prev => prev.filter(i => i.id !== id));
    // 復原時以最新狀態計算,並固定寫回「刪除當下」的月份(使用者可能已切換月份)
    const key = viewKey;
    undoToast(`已刪除「${removed.name}」`, () => {
      setMonthlyRecords(prev => {
        const rec = resolveMonthRecord(prev, key, cashflowTemplate);
        return { ...prev, [key]: { ...rec, [type]: restoreInto(rec[type], removed, index) } };
      });
    });
  };
  const handleUpdateFixedItem = (type: 'income' | 'expense', id: string, name: string, amount: number, customCategory?: string) => {
    const fn = (prev: CashFlowItem[]) => prev.map(i => i.id === id ? { ...i, name, amount, customCategory } : i);
    if (type === 'income') setViewIncome(fn);
    else setViewExpense(fn);
  };

  // One-time entry handlers
  const handleAddOneTimeEntry = (category: AnnualEntryCategory, name: string, amount: number) => {
    if (!name.trim() || !amount) {
      toast('請輸入名稱與金額', 'error');
      return;
    }
    setAnnualEntries(prev => [...prev, { id: Date.now().toString(), year: selectedYear, month: selectedMonth, name: name.trim(), amount, category }]);
    if (INCOME_ENTRY_KEYS.has(category)) setIsAddingOneTimeIncome(false);
    else setIsAddingOneTimeExpense(false);
  };
  const handleDeleteOneTimeEntry = (id: string) => {
    const { removed, index } = removeById(annualEntries, id);
    if (!removed) return;
    setAnnualEntries(prev => prev.filter(e => e.id !== id));
    undoToast(`已刪除「${removed.name}」`, () => setAnnualEntries(prev => restoreInto(prev, removed, index)));
  };

  // 12-month trend
  const monthTrend = useMemo(() => {
    const base = new Date(selectedYear, selectedMonth - 1, 1);
    return Array.from({ length: 12 }, (_, i) => {
      const d   = new Date(base.getFullYear(), base.getMonth() - 11 + i, 1);
      const y   = d.getFullYear();
      const m   = d.getMonth() + 1;
      const key = monthKey(d);
      const rec = resolveMonthRecord(monthlyRecords, key, cashflowTemplate);
      let inc = rec.income.reduce( (s, it) => s + it.amount, 0) + Math.round(stakingEarnIncome);
      let exp = rec.expense.reduce((s, it) => s + it.amount, 0) + Math.round(stakingBorrowCost) + totalLoanPayments;
      for (const entry of incomeEntries) {
        if (entry.year === y && entry.month === m) {
          if (INCOME_ENTRY_KEYS.has(entry.category)) inc += entry.amount;
          else exp += entry.amount;
        }
      }
      return { label: `${m}月`, income: Math.round(inc), expense: Math.round(exp), net: Math.round(inc - exp) };
    });
  }, [monthlyRecords, cashflowTemplate, incomeEntries, selectedYear, selectedMonth,
      stakingEarnIncome, stakingBorrowCost, totalLoanPayments]);

  return (
    <>
      <CashflowPageHeader
        year={selectedYear} month={selectedMonth}
        onPrev={prevMonth} onNext={nextMonth}
        totalIncome={monthTotalIncome} totalExpense={monthTotalExpense}
        netAmount={monthNet} showValues={showValues}
        activeTab={activeTab} onTabChange={setActiveTab}
      />

      {activeTab === 'flow' && (
        <>
          <CashflowFilterBar
            filterType={filterType} onFilterType={setFilterType}
            filterKeyword={filterKeyword} onFilterKeyword={setFilterKeyword}
          />
          <CashflowKPICards
            totalIncome={monthTotalIncome} totalExpense={monthTotalExpense}
            netAmount={monthNet}
            oneTimeIncomeTotal={monthOneTimeIncomeTotal}
            oneTimeExpenseTotal={monthOneTimeExpenseTotal}
            formatCurrency={formatCurrency}
          />

          {isFutureMonth && !storedRecord && (
            <p className="mb-4 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm text-indigo-700">
              未來月份：以下為沿用最近月份的預估，編輯任一項目後才會建立這個月的紀錄。
            </p>
          )}

          <FixedItemsSection
            filterType={filterType}
            incomeItems={incomeItems} expenseItems={expenseItems}
            isAddingIncome={isAddingIncome} setIsAddingIncome={setIsAddingIncome}
            isAddingExpense={isAddingExpense} setIsAddingExpense={setIsAddingExpense}
            debouncedKeyword={debouncedKeyword}
            customCategories={customCategories} showValues={showValues}
            viewBaseExpense={viewBaseExpense} formatCurrency={formatCurrency}
            onAddIncome={handleAddFixedIncome} onAddExpense={handleAddFixedExpense}
            onUpdate={handleUpdateFixedItem} onDelete={handleDeleteFixedItem}
          />

          <OneTimeEntriesSection
            selectedYear={selectedYear} selectedMonth={selectedMonth}
            monthOneTimeIncome={monthOneTimeIncome} monthOneTimeExpense={monthOneTimeExpense}
            monthOneTimeIncomeTotal={monthOneTimeIncomeTotal} monthOneTimeExpenseTotal={monthOneTimeExpenseTotal}
            isAddingOneTimeIncome={isAddingOneTimeIncome} setIsAddingOneTimeIncome={setIsAddingOneTimeIncome}
            isAddingOneTimeExpense={isAddingOneTimeExpense} setIsAddingOneTimeExpense={setIsAddingOneTimeExpense}
            showValues={showValues} formatCurrency={formatCurrency}
            onAddEntry={handleAddOneTimeEntry} onDeleteEntry={handleDeleteOneTimeEntry}
          />

          {/* 12-month trend chart */}
          <MonthTrendChart
            data={monthTrend}
            showValues={showValues}
            formatCurrency={formatCurrency}
          />

        </>
      )}

      {activeTab === 'annual' && (
        <AnnualTracker />
      )}

      {activeTab === 'category' && (
        <CategoryAnalysisTab
          expenseItems={expenseItems}
          customCategories={customCategories}
          setCustomCategories={setCustomCategories}
          setExpenseItems={(fn) => setViewExpense(fn)}
          showValues={showValues}
        />
      )}
    </>
  );
}
