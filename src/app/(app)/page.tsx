"use client";

import { useState, useMemo, useEffect } from 'react';
import { Plus, Camera, Target } from 'lucide-react';
import dynamic from 'next/dynamic';
import { HeroKPI } from '../../components/HeroKPI';
import { AssetCategoryCard } from '../../components/assets/AssetCategoryCard';
import type { AssetDraft } from '../../lib/assetDraft';
import { LiabilitiesCard } from '../../components/LiabilityComponents';
import { HealthScoreCard } from '../../components/HealthScoreCard';
import { ChartSkeleton } from '../../components/ui/Skeleton';
import { LoadWhenVisible } from '../../components/ui/LoadWhenVisible';
import { ErrorBoundary } from '../../components/ErrorBoundary';

import { useDataActions, usePortfolioSummary, useGoals } from '../../context/AppContext';
import { netWorthGoalOf, upsertNetWorthGoal } from '../../lib/goalUtils';
import { useAssetContext } from '../../context/AssetContext';
import { useLoanContext } from '../../context/LoanContext';
import { useBillsContext } from '../../context/BillsContext';
import { dueCardReminders } from '../../lib/creditCard';
import { localDateStr } from '../../lib/dateUtils';
import { useSettingsContext } from '../../context/SettingsContext';
import { CashflowSummaryBar } from '../../components/dashboard/CashflowSummaryBar';
import { TodaySummary } from '../../components/dashboard/TodaySummary';
import { GettingStartedGuide } from '../../components/dashboard/GettingStartedGuide';
import { AssetsSectionHint, LiabilitiesSectionHint } from '../../components/dashboard/DashboardHints';
import { ClearDemoDialog } from '../../components/onboarding/DemoDialogs';
import { EmptyAssetsPrompt } from '../../components/dashboard/EmptyAssetsPrompt';
import { LeftoverDemoNotice } from '../../components/dashboard/LeftoverDemoNotice';
import { QuoteStatusNotice } from '../../components/QuoteStatusNotice';
import { useDemoStatus } from '../../hooks/useDemoStatus';
import { useQuotesPending } from '../../hooks/useQuotesPending';
import { useRepositories } from '../../context/RepositoryContext';
import { useToast } from '../../context/ToastContext';
import { removeById } from '../../lib/undo';
import { withItemTimestamps } from '../../lib/assetFreshness';
import {
  buildPreviewSnapshots, ASSET_CATEGORY_TEMPLATES, type DemoPersonaKey,
} from '../../lib/demoData';
import { dashboardAlerts, liquidAssetsOf } from '../../lib/dashboardAlerts';
import { homeLayout } from '../../lib/homeLayout';
import { budgetAlerts } from '../../lib/categoryBudget';
import { resolveMonthRecord } from '../../lib/cashflowCalc';
import { useCashFlowContext } from '../../context/CashFlowContext';
import { DashboardAlerts } from '../../components/dashboard/DashboardAlerts';
import { AddCategoryForm } from '../../components/dashboard/AddCategoryForm';

const NetWorthChart = dynamic(
  () => import('../../components/NetWorthChart').then(m => ({ default: m.NetWorthChart })),
  { loading: () => <ChartSkeleton height="h-56" />, ssr: false }
);
// 首屏下方的內容:拆成獨立檔案,閒置時才載入、渲染(見 LoadWhenVisible idle)
const SnapshotTable = dynamic(
  () => import('../../components/dashboard/SnapshotTable').then(m => ({ default: m.SnapshotTable })),
  { ssr: false }
);
const FinancialGoals = dynamic(
  () => import('../../components/FinancialGoals').then(m => ({ default: m.FinancialGoals })),
  { ssr: false }
);
const AssetAllocationChart = dynamic(
  () => import('../../components/AssetAllocationChart').then(m => ({ default: m.AssetAllocationChart })),
  { loading: () => <ChartSkeleton height="h-48" />, ssr: false }
);

/** 新增大類時依序輪替的顏色 */
const CATEGORY_COLORS = [
  { colorClass: 'bg-violet-400', bgClass: 'bg-violet-50' },
  { colorClass: 'bg-orange-400', bgClass: 'bg-orange-50' },
  { colorClass: 'bg-teal-400',   bgClass: 'bg-teal-50'   },
  { colorClass: 'bg-pink-400',   bgClass: 'bg-pink-50'   },
  { colorClass: 'bg-yellow-400', bgClass: 'bg-yellow-50' },
];

export default function DashboardPage() {
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const { showValues } = useSettingsContext();
  // 淨資產目標存在財務目標裡(trackNetWorth),首頁卡片可直接設定
  const { goals, setGoals } = useGoals();
  const netWorthGoal = netWorthGoalOf(goals)?.targetAmount ?? 0;
  const setNetWorthGoal = (v: number) => setGoals(prev => upsertNetWorthGoal(prev, v));
  const { pledgeItems } = useLoanContext();
  const { creditCards } = useBillsContext();
  const { assets, combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, snapshots, addCategory, updateCategory, removeCategory, addAssetItem, updateAssetItem, confirmAssetItems, removeAssetItem, restoreAssetItem, reorderAssetItems, addLiability, updateLiability, removeLiability, restoreLiability, removeSnapshot, liabilities, replaceAssets } = useAssetContext();
  const { toast, undoToast } = useToast();
  const { assetsLoading, totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, avgMonthlyExpense, avgMonthlyNetCashFlow, netWorth, momDelta, takeSnapshot } = usePortfolioSummary();
  const { loadDemoDataset, clearDemoData } = useDataActions();
  const { mode } = useRepositories();
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);

  // 全部都是範例才算「範例資料」;自己的資料裡混著範例項目時只提示可移除範例項目
  const demoStatus = useDemoStatus();
  const quotesPending = useQuotesPending();
  const isDemoData = demoStatus.isPureDemo;
  const [leftoverDismissed, setLeftoverDismissed] = useState(false);
  const [goalsExpanded, setGoalsExpanded] = useState(false);
  // 從入門清單或年度回顧前往財務目標(#section-goals)時,收合的目標區直接展開
  useEffect(() => {
    const expandIfTargeted = () => {
      if (window.location.hash === '#section-goals') setGoalsExpanded(true);
    };
    expandIfTargeted();
    window.addEventListener('hashchange', expandIfTargeted);
    return () => window.removeEventListener('hashchange', expandIfTargeted);
  }, []);


  // 新手（尚無足夠歷史快照）時，淨值趨勢圖以目前數字模擬一條「範例趨勢」給使用者預覽
  const previewSnapshots = useMemo(
    () => (snapshots.length < 2 && totalAssets > 0
      ? buildPreviewSnapshots({ totalAssets, totalLiabilities })
      : undefined),
    [snapshots.length, totalAssets, totalLiabilities],
  );

  const hasNoAssetItems = !assetsLoading && assets.every(c => c.items.length === 0);
  const canLoadDemo = hasNoAssetItems && liabilities.length === 0;
  const missingTemplateCategories = ASSET_CATEGORY_TEMPLATES.filter(t => !assets.some(c => c.id === t.id));

  const handleLoadDemo = (key: DemoPersonaKey) => {
    loadDemoDataset(key);
  };
  const handleApplyCategoryTemplates = () => {
    void replaceAssets([...assets, ...missingTemplateCategories.map(t => ({ ...t, updatedAt: new Date().toISOString() }))])
      .catch(() => toast('儲存失敗，請稍後再試', 'error'));
  };

  // 完全空白的新使用者先收起沒有內容的區塊,手機第一屏就能接到「資產分佈」
  const layout = homeLayout({
    assetsLoading, isDemoData, totalAssets, totalLiabilities,
    totalMonthlyIncome, totalMonthlyExpense,
    snapshotCount: snapshots.length, goalCount: goals.length,
  });

  // 年度回顧入口:至少有一個月的紀錄才顯示,第一天就推「回顧出爐」內容會是空的
  const hasMonthOfHistory = useMemo(() => {
    if (snapshots.length === 0) return false;
    const earliest = snapshots.reduce((min, s) => (s.date < min ? s.date : min), snapshots[0].date);
    return Date.now() - new Date(earliest).getTime() >= 30 * 86_400_000;
  }, [snapshots]);

  const liquidAssets = useMemo(() => liquidAssetsOf(assets), [assets]);
  // 緊急預備金看平均月支出(繳保費的月份不會突然變短)
  const runwayMonths = avgMonthlyExpense > 0 ? liquidAssets / avgMonthlyExpense : null;

  // 本月各類別支出 vs 月預算(與收支頁「類別分析」同一份本月紀錄)
  const { monthlyRecords, cashflowTemplate, currentMonthKey, categoryBudgets } = useCashFlowContext();
  const budgetUsage = useMemo(
    () => budgetAlerts(resolveMonthRecord(monthlyRecords, currentMonthKey, cashflowTemplate).expense, categoryBudgets),
    [monthlyRecords, currentMonthKey, cashflowTemplate, categoryBudgets],
  );

  // 雲端資料載入中不顯示警示,避免用空資料算出誤導性結果
  const alerts = useMemo(
    () => (assetsLoading ? [] : dashboardAlerts({
      monthlyNetCashFlow, runwayMonths, pledgeItems, showValues, budgetUsage,
      cardReminders: dueCardReminders(creditCards, localDateStr()),
    })),
    [monthlyNetCashFlow, runwayMonths, pledgeItems, showValues, budgetUsage, creditCards, assetsLoading],
  );

  const handleAddCategory = (title: string, description: string) => {
    const color = CATEGORY_COLORS[assets.length % CATEGORY_COLORS.length];
    addCategory({ title, description, colorClass: color.colorClass, bgClass: color.bgClass });
    toast(`已新增「${title}」類別`);
  };
  const handleUpdateAsset = (categoryId: string, itemId: string, draft: AssetDraft) =>
    updateAssetItem(categoryId, itemId, draft);
  const handleDeleteAsset = (categoryId: string, itemId: string) => {
    const category = assets.find(c => c.id === categoryId);
    if (!category) return;
    // 先補上項目時間,復原後過期提醒才會跟刪除前一樣
    const { removed, index } = removeById(withItemTimestamps(category).items, itemId);
    if (!removed) return;
    removeAssetItem(categoryId, itemId);
    undoToast(`已刪除「${removed.name}」`, () => restoreAssetItem(categoryId, removed, index));
  };
  const handleUpdateCategory = (id: string, title: string, description: string, colorClass: string, bgClass: string) =>
    updateCategory(id, { title, description, colorClass, bgClass });
  const handleDeleteCategory = removeCategory;
  const handleAddAsset = (categoryId: string, draft: AssetDraft) =>
    addAssetItem(categoryId, draft.name, draft.amount, draft);
  const handleUpdateLiability = (itemId: string, newName: string, newAmount: number) =>
    updateLiability(itemId, { name: newName, amount: newAmount });
  const handleDeleteLiability = (itemId: string) => {
    const { removed, index } = removeById(liabilities, itemId);
    if (!removed) return;
    removeLiability(itemId);
    undoToast(`已刪除「${removed.name}」`, () => restoreLiability(removed, index));
  };
  const handleAddLiability = (name: string, amount: number) => addLiability({ name, amount });

  const handleSnapshot = () => {
    if (totalAssets === 0 && netWorth === 0) { toast('還沒有資料可以記錄，請先新增資產', 'error'); return; }
    takeSnapshot();
    toast('已記錄今天的資產');
  };

  return (
    <div className="pb-4">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">個人資產狀態總覽</h1>
          <p className="text-sm text-gray-500 mt-1">
            一頁看懂你有多少錢、欠多少錢、每月存多少
            <span className="text-gray-400">
              {mode === 'cloud' ? '（已登入，資料會同步到雲端）' : '（未登入，資料只保存在這台裝置）'}
            </span>
          </p>
        </div>
        <button
          onClick={handleSnapshot}
          title="把今天的資產數字存成一筆紀錄，用來畫出淨值趨勢（系統每天也會自動記錄一次）"
          className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-200"
        >
          <Camera className="w-4 h-4" />
          記錄今天
        </button>
      </div>

      {/* 純範例資料的說明在全站頂端的 DemoModeBar */}
      {demoStatus.hasLeftoverDemo && !leftoverDismissed && (
        <LeftoverDemoNotice
          count={demoStatus.demo}
          onRemove={() => setConfirmClearDemo(true)}
          onDismiss={() => setLeftoverDismissed(true)}
        />
      )}

      {confirmClearDemo && (
        <ClearDemoDialog
          demoCount={demoStatus.demo}
          ownCount={demoStatus.own}
          onConfirm={opts => { clearDemoData(opts); setConfirmClearDemo(false); }}
          onCancel={() => setConfirmClearDemo(false)}
        />
      )}

      <GettingStartedGuide isDemoData={isDemoData} onClearDemo={() => setConfirmClearDemo(true)} />

      <DashboardAlerts alerts={alerts} />

      <QuoteStatusNotice className="mb-6" />

      {/* 淨資產是最核心的數字,放在最上面(手機不用往下滑就看得到) */}
      <div id="section-networth" className="scroll-mt-24">
      <HeroKPI
        netWorth={netWorth}
        totalAssets={totalAssets}
        totalLiabilities={totalLiabilities}
        showValues={showValues}
        netWorthGoal={netWorthGoal}
        setNetWorthGoal={setNetWorthGoal}
        monthlyNetCashFlow={avgMonthlyNetCashFlow}
        momDelta={momDelta}
        compact={layout.compactKpi}
        pending={quotesPending}
      />
      </div>

      {layout.showToday && <TodaySummary showReview={hasMonthOfHistory} />}

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-10">
        {layout.showCashflow && (
          <div className="min-w-0 lg:col-span-6">
            <CashflowSummaryBar
              totalMonthlyIncome={totalMonthlyIncome}
              totalMonthlyExpense={totalMonthlyExpense}
              monthlyNetCashFlow={monthlyNetCashFlow}
              runwayMonths={runwayMonths}
            />
          </div>
        )}
        <div className={layout.showCashflow ? 'min-w-0 lg:col-span-4' : 'min-w-0 lg:col-span-10'}>
          <HealthScoreCard />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div id="section-assets" className="lg:col-span-2 space-y-6 scroll-mt-24">
          <div className="flex flex-wrap items-center gap-1">
            <h3 className="text-lg font-bold text-gray-900">資產分佈</h3>
            <AssetsSectionHint />
            <button
              onClick={() => setIsAddingCategory(true)}
              title="新增一個資產類別(例如「海外資產」);要記一筆錢請用各類別卡片裡的「新增項目」"
              className="ml-auto flex items-center gap-1 px-2 py-1 text-sm text-gray-500 rounded-lg hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              新增類別
            </button>
          </div>

          {isAddingCategory && (
            <AddCategoryForm onAdd={handleAddCategory} onClose={() => setIsAddingCategory(false)} />
          )}

          {hasNoAssetItems && (
            <EmptyAssetsPrompt
              canApplyTemplates={missingTemplateCategories.length > 0}
              onApplyTemplates={handleApplyCategoryTemplates}
              canLoadDemo={canLoadDemo}
              onPickPersona={handleLoadDemo}
            />
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {combinedAssets.map((category) => (
              <AssetCategoryCard
                key={category.id}
                category={category}
                onUpdateAsset={handleUpdateAsset}
                onConfirmAssets={confirmAssetItems}
                onDeleteAsset={handleDeleteAsset}
                onAddAsset={handleAddAsset}
                onReorderAssetItems={reorderAssetItems}
                onUpdateCategory={handleUpdateCategory}
                onDeleteCategory={handleDeleteCategory}
              />
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-1">
            <h3 className="text-lg font-bold text-gray-900">負債明細</h3>
            <LiabilitiesSectionHint />
          </div>
          <LiabilitiesCard
            liabilities={combinedLiabilities}
            totalLiabilities={totalLiabilities}
            onUpdateLiability={handleUpdateLiability}
            onDeleteLiability={handleDeleteLiability}
            onAddLiability={handleAddLiability}
          />
        </div>
      </div>

      {/* 圖表在首屏下方:捲到附近才載入 recharts,首次開站不必下載、執行 */}
      <LoadWhenVisible fallback={<ChartSkeleton height="h-48" />}>
        <ErrorBoundary>
          <AssetAllocationChart
            combinedAssets={combinedAssets}
            totalAssets={totalAssets}
            showValues={showValues}
          />
        </ErrorBoundary>
      </LoadWhenVisible>

      {layout.showTrend && (
        <>
          <LoadWhenVisible fallback={<ChartSkeleton height="h-56" />}>
            <ErrorBoundary>
              <NetWorthChart
                snapshots={snapshots}
                showValues={showValues}
                loading={assetsLoading}
                previewSnapshots={previewSnapshots}
              />
            </ErrorBoundary>
          </LoadWhenVisible>
          {/* 每日紀錄(預設收合)緊接在走勢圖下方:點任一天看細項 */}
          <div className="mb-8 -mt-2">
            <LoadWhenVisible idle fallback={<div className="h-14" />}>
              <SnapshotTable
                snapshots={snapshots}
                showValues={showValues}
                onDelete={removeSnapshot}
                loading={assetsLoading}
              />
            </LoadWhenVisible>
          </div>
        </>
      )}

      {/* 入門清單的「建立目標」會捲到這裡,收合時也保留錨點 */}
      <div id="section-goals" className="scroll-mt-24">
        {layout.collapseGoals && !goalsExpanded ? (
          <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-gray-200 bg-white px-5 py-4">
            <Target className="w-5 h-5 shrink-0 text-indigo-500" />
            <p className="min-w-0 flex-1 text-sm text-gray-500">
              記下資產後，可以設定緊急預備金、購屋頭期款等目標，追蹤存款進度。
            </p>
            <button
              onClick={() => setGoalsExpanded(true)}
              className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
            >
              設定財務目標
            </button>
          </div>
        ) : (
          <LoadWhenVisible idle fallback={<div className="h-48" />}>
            <FinancialGoals />
          </LoadWhenVisible>
        )}
      </div>

    </div>
  );
}
