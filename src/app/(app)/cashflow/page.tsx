"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import { useCashFlowContext } from '../../../context/CashFlowContext';
import { useCashflowSources } from '../../../hooks/useCashflowSources';
import { useBillsContext } from '../../../context/BillsContext';
import { useSettingsContext } from '../../../context/SettingsContext';
import type { CashFlowItem, AnnualEntryCategory, MonthRecord } from '../../../types';
import { monthKey } from '../../../lib/utils';
import { AnnualTracker } from '../../../components/AnnualTracker';
import { useToast } from '../../../context/ToastContext';
import { removeById, restoreInto } from '../../../lib/undo';
import dynamic from 'next/dynamic';
import { ChartSkeleton } from '../../../components/ui/Skeleton';
import { CashflowPageHeader } from '../../../components/cashflow/CashflowPageHeader';
import { GuideReturnBanner } from '../../../components/dashboard/GuideReturnBanner';
import { isDemoId } from '../../../lib/demoData';
import { CashflowFilterBar } from '../../../components/cashflow/CashflowFilterBar';
import { FixedItemsSection } from '../../../components/cashflow/FixedItemsSection';
import { OneTimeEntriesSection } from '../../../components/cashflow/OneTimeEntriesSection';
import { matchesKeyword } from '../../../components/cashflow/entryCategories';
import { ONE_TIME_INCOME_CATEGORIES, resolveMonthRecord, computeMonthCashflow } from '../../../lib/cashflowCalc';
import { useAppStateContext } from '../../../context/AppStateContext';
import { buildCashflowCsvRows } from '../../../lib/cashflowExport';
import { downloadCSV } from '../../../lib/stockCalc';

// 圖表(recharts)延後載入,縮小首次載入的 JS
const CategoryAnalysisTab = dynamic(
  () => import('../../../components/cashflow/CategoryAnalysisTab').then(m => ({ default: m.CategoryAnalysisTab })),
  { loading: () => <ChartSkeleton height="h-64" />, ssr: false }
);
const MonthTrendChart = dynamic(
  () => import('../../../components/cashflow/MonthTrendChart').then(m => ({ default: m.MonthTrendChart })),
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
  // 收支計算來源(固定、一次性與股利、存款利息、貸款、質押利息、保費),與首頁、Email 報表同一個函式
  const cashflowSources = useCashflowSources();
  const {
    monthlyRecords, setMonthlyRecords, cashflowTemplate, annualEntries, setAnnualEntries,
    customCategories, setCustomCategories, currentMonthKey,
  } = useCashFlowContext();
  // 雲端資料載入完成前不自動建立本月紀錄(寫入會被拒絕,且會誤判為「沒有紀錄」)
  const { ready: stateReady } = useAppStateContext();

  const { toast, undoToast } = useToast();

  const [viewDate, setViewDate] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const selectedYear  = viewDate.year;
  const selectedMonth = viewDate.month;
  const viewKey = `${viewDate.year}-${String(viewDate.month).padStart(2, '0')}`;
  const storedRecord = monthlyRecords[viewKey];
  const isFutureMonth = viewKey > currentMonthKey;

  // 匯出顯示中年度的收支:今年只到本月(未來月份尚未發生),其他年度整年
  const handleExportCsv = () => {
    const [curYear, curMonth] = currentMonthKey.split('-').map(Number);
    const lastMonth = selectedYear === curYear ? curMonth : 12;
    downloadCSV(`收支明細-${selectedYear}.csv`, buildCashflowCsvRows(cashflowSources, selectedYear, lastMonth));
    toast(`已下載 ${selectedYear} 年收支明細`);
  };
  // 沒有紀錄的月份:沿用最近一個有紀錄的月份(id 依月份固定產生,編輯時才寫入)
  const viewRecord = useMemo(
    () => storedRecord ?? withMonthIds(resolveMonthRecord(monthlyRecords, viewKey, cashflowTemplate), viewKey),
    [storedRecord, monthlyRecords, viewKey, cashflowTemplate],
  );
  const incomeItems  = viewRecord.income;
  const expenseItems = viewRecord.expense;

  // 以 prev(最新值)為基礎計算:版本衝突重送時,才不會用畫面上的舊值蓋掉其他裝置的修改
  const updateView = (fn: (rec: MonthRecord) => MonthRecord) => {
    setMonthlyRecords(prev => ({ ...prev, [viewKey]: fn(prev[viewKey] ?? viewRecord) }));
  };
  const setViewIncome = (fn: (prev: CashFlowItem[]) => CashFlowItem[]) =>
    updateView(rec => ({ ...rec, income: fn(rec.income) }));
  const setViewExpense = (fn: (prev: CashFlowItem[]) => CashFlowItem[]) =>
    updateView(rec => ({ ...rec, expense: fn(rec.expense) }));
  // 支援 /cashflow#category 這類連結直接開啟指定分頁(例如首頁的預算提醒)。
  // 頁面只在用戶端掛載後才渲染(見 ClientLayout),可直接讀 location
  const [activeTab, setActiveTab] = useState<'flow' | 'category' | 'annual'>(() => {
    const tab = window.location.hash.slice(1);
    return tab === 'category' || tab === 'annual' ? tab : 'flow';
  });
  const [isAddingIncome, setIsAddingIncome] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [isAddingOneTimeIncome, setIsAddingOneTimeIncome] = useState(false);
  const [isAddingOneTimeExpense, setIsAddingOneTimeExpense] = useState(false);

  // Filter state for the flow tab
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterKeyword, setFilterKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedKeyword(filterKeyword.trim()), 200);
    return () => clearTimeout(t);
  }, [filterKeyword]);

  // 本月與過去月份沒有紀錄時,自動以沿用的項目建立紀錄;未來月份只顯示預估,不寫入
  const shouldSeed = stateReady && !storedRecord && !isFutureMonth
    && (viewRecord.income.length > 0 || viewRecord.expense.length > 0);
  // 同一個月份只提示一次(effect 在寫入完成前可能再跑一次)
  const seededKeyRef = useRef('');
  useEffect(() => {
    if (!shouldSeed) return;
    setMonthlyRecords(prev => (prev[viewKey] ? prev : { ...prev, [viewKey]: viewRecord }));
    if (seededKeyRef.current === viewKey) return;
    seededKeyRef.current = viewKey;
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
  const incomeEntries = cashflowSources.entries;
  // This month's one-time entries
  const monthEntries = useMemo(() =>
    incomeEntries.filter(e => e.year === selectedYear && e.month === selectedMonth),
    [incomeEntries, selectedYear, selectedMonth]
  );
  const monthOneTimeIncome  = useMemo(() => monthEntries.filter(e => INCOME_ENTRY_KEYS.has(e.category)), [monthEntries]);
  const monthOneTimeExpense = useMemo(() => monthEntries.filter(e => !INCOME_ENTRY_KEYS.has(e.category)), [monthEntries]);
  const monthOneTimeIncomeTotal  = useMemo(() => monthOneTimeIncome.reduce((s, e) => s + e.amount, 0),  [monthOneTimeIncome]);
  const monthOneTimeExpenseTotal = useMemo(() => monthOneTimeExpense.reduce((s, e) => s + e.amount, 0), [monthOneTimeExpense]);

  // 顯示中月份的收支(固定 + 一次性 + 自動帶入)
  const viewCf = useMemo(
    () => computeMonthCashflow(cashflowSources, viewKey, viewRecord),
    [cashflowSources, viewKey, viewRecord],
  );
  // 保單頁的保費已自動列入:固定支出裡名稱或類別含「保險/保費」的項目可能重複
  const { insurancePolicies } = useBillsContext();
  const duplicatePremiumItems = useMemo(
    () => insurancePolicies.length === 0 ? [] : expenseItems.filter(i => /保險|保費/.test(`${i.name}${i.customCategory ?? ''}`)),
    [insurancePolicies.length, expenseItems],
  );
  // 固定支出區塊的合計:使用者登錄的固定支出 + 自動帶入(貸款、質押利息、保費)
  const viewBaseExpense = viewCf.fixedExpense + viewCf.autoExpense;

  // Fixed item handlers
  const handleAddFixedIncome = (name: string, amount: number, customCategory?: string) => {
    setViewIncome(prev => [...prev, { id: `${viewKey}-inc-${Date.now()}`, name, amount, category: 'General', isRecurring: true, customCategory }]);
    setIsAddingIncome(false);
    toast(`已新增「${name}」`);
  };
  const handleAddFixedExpense = (name: string, amount: number, customCategory?: string) => {
    setViewExpense(prev => [...prev, { id: `${viewKey}-exp-${Date.now()}`, name, amount, category: 'General', isRecurring: true, customCategory }]);
    setIsAddingExpense(false);
    toast(`已新增「${name}」`);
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

  // 一次移除所有重複的保險項目(逐筆呼叫 handleDeleteFixedItem 會以同一份舊資料計算,只刪得掉最後一筆)
  const handleRemoveDuplicatePremiums = () => {
    const ids = new Set(duplicatePremiumItems.map(i => i.id));
    const before = viewRecord.expense;
    const key = viewKey;
    setViewExpense(prev => prev.filter(i => !ids.has(i.id)));
    undoToast(`已移除 ${ids.size} 筆保險支出`, () => {
      setMonthlyRecords(prev => {
        const rec = resolveMonthRecord(prev, key, cashflowTemplate);
        return { ...prev, [key]: { ...rec, expense: before } };
      });
    });
  };

  // One-time entry handlers
  const handleAddOneTimeEntry = (category: AnnualEntryCategory, name: string, amount: number) => {
    setAnnualEntries(prev => [...prev, { id: Date.now().toString(), year: selectedYear, month: selectedMonth, name, amount, category }]);
    toast(`已新增「${name}」`);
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
      const d = new Date(base.getFullYear(), base.getMonth() - 11 + i, 1);
      const cf = computeMonthCashflow(cashflowSources, monthKey(d));
      return { label: `${d.getMonth() + 1}月`, income: Math.round(cf.income), expense: Math.round(cf.expense), net: Math.round(cf.net) };
    });
  }, [cashflowSources, selectedYear, selectedMonth]);

  // 搜尋時,目前顯示的收支裡完全沒有符合的項目
  const searched = [
    ...(filterType === 'expense' ? [] : [...incomeItems, ...monthOneTimeIncome]),
    ...(filterType === 'income' ? [] : [...expenseItems, ...monthOneTimeExpense]),
  ];
  const noMatch = !!debouncedKeyword
    && !searched.some(i => matchesKeyword(i.name, debouncedKeyword, 'customCategory' in i ? i.customCategory : undefined));

  return (
    <>
      <CashflowPageHeader
        year={selectedYear} month={selectedMonth}
        onPrev={prevMonth} onNext={nextMonth}
        cf={viewCf}
        activeTab={activeTab} onTabChange={setActiveTab}
        onExport={handleExportCsv}
      />

      {activeTab === 'flow' && (
        <>
          <GuideReturnBanner
            done={incomeItems.some(i => !isDemoId(i.id)) && expenseItems.some(i => !isDemoId(i.id))}
            text="收入和支出都填好了，系統已算出儲蓄率與緊急預備金。"
          />
          <CashflowFilterBar
            filterType={filterType} onFilterType={setFilterType}
            filterKeyword={filterKeyword} onFilterKeyword={setFilterKeyword}
          />

          {duplicatePremiumItems.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span className="flex-1 min-w-[14rem]">
                保單頁的保費已在繳費月份自動列入支出，固定支出裡的
                「{duplicatePremiumItems.map(i => i.name).join('」「')}」可能重複計算。
              </span>
              <button
                onClick={handleRemoveDuplicatePremiums}
                className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
              >
                從本月起移除
              </button>
            </div>
          )}

          {isFutureMonth && !storedRecord && (
            <p className="mb-4 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm text-indigo-700">
              未來月份：以下為沿用最近月份的預估，編輯任一項目後才會建立這個月的紀錄。
            </p>
          )}

          {noMatch ? (
            <div className="mb-8 rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-gray-700">找不到符合「{debouncedKeyword}」的項目</p>
              <button onClick={() => { setFilterKeyword(''); setFilterType('all'); }} className="mt-3 text-sm font-semibold text-indigo-600 hover:underline">
                清除搜尋
              </button>
            </div>
          ) : <>
          <FixedItemsSection
            filterType={filterType}
            incomeItems={incomeItems} expenseItems={expenseItems}
            isAddingIncome={isAddingIncome} setIsAddingIncome={setIsAddingIncome}
            isAddingExpense={isAddingExpense} setIsAddingExpense={setIsAddingExpense}
            debouncedKeyword={debouncedKeyword}
            customCategories={customCategories}
            viewBaseExpense={viewBaseExpense} monthKey={viewKey}
            onAddIncome={handleAddFixedIncome} onAddExpense={handleAddFixedExpense}
            onUpdate={handleUpdateFixedItem} onDelete={handleDeleteFixedItem}
          />

          <OneTimeEntriesSection
            selectedYear={selectedYear} selectedMonth={selectedMonth}
            monthOneTimeIncome={monthOneTimeIncome} monthOneTimeExpense={monthOneTimeExpense}
            monthOneTimeIncomeTotal={monthOneTimeIncomeTotal} monthOneTimeExpenseTotal={monthOneTimeExpenseTotal}
            isAddingOneTimeIncome={isAddingOneTimeIncome} setIsAddingOneTimeIncome={setIsAddingOneTimeIncome}
            isAddingOneTimeExpense={isAddingOneTimeExpense} setIsAddingOneTimeExpense={setIsAddingOneTimeExpense}
            onAddEntry={handleAddOneTimeEntry} onDeleteEntry={handleDeleteOneTimeEntry}
            filterType={filterType} keyword={debouncedKeyword}
          />
          </>}

          {/* 12-month trend chart */}
          <MonthTrendChart
            data={monthTrend}
            showValues={showValues}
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
