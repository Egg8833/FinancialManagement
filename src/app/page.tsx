"use client";

import { useState, useMemo } from 'react';
import { Plus, X, Check, Sparkles, Camera, LayoutGrid, Wand2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { HeroKPI } from '../components/HeroKPI';
import { AssetCategoryCard, type AssetDraft } from '../components/AssetComponents';
import { LiabilitiesCard } from '../components/LiabilityComponents';
import { HealthScoreCard } from '../components/HealthScoreCard';
import { FinancialGoals } from '../components/FinancialGoals';
import { ChartSkeleton } from '../components/ui/Skeleton';
import { ErrorBoundary } from '../components/ErrorBoundary';

const NetWorthChart = dynamic(
  () => import('../components/NetWorthChart').then(m => ({ default: m.NetWorthChart })),
  { loading: () => <ChartSkeleton height="h-56" />, ssr: false }
);
const AssetAllocationChart = dynamic(
  () => import('../components/AssetAllocationChart').then(m => ({ default: m.AssetAllocationChart })),
  { loading: () => <ChartSkeleton height="h-48" />, ssr: false }
);
import { useDataActions, usePortfolioSummary, useGoals } from '../context/AppContext';
import { netWorthGoalOf, upsertNetWorthGoal } from '../lib/goalUtils';
import { useAssetContext } from '../context/AssetContext';
import { useLoanContext } from '../context/LoanContext';
import { useSettingsContext } from '../context/SettingsContext';
import { formatCurrency as _fmt } from '../lib/utils';
import { CashflowSummaryBar } from '../components/dashboard/CashflowSummaryBar';
import { TodaySummary } from '../components/dashboard/TodaySummary';
import { SnapshotTable } from '../components/dashboard/SnapshotTable';
import Link from 'next/link';
import { GettingStartedGuide } from '../components/dashboard/GettingStartedGuide';
import { SectionHint } from '../components/dashboard/SectionHint';
import { ClearDemoDialog, PersonaPicker } from '../components/onboarding/DemoDialogs';
import { useRepositories } from '../context/RepositoryContext';
import { useToast } from '../context/ToastContext';
import { removeById } from '../lib/undo';
import {
  buildPreviewSnapshots, ASSET_CATEGORY_TEMPLATES, isDemoAssets, detectDemoPersona, type DemoPersonaKey,
} from '../lib/demoData';
import { isBorrow } from '../lib/stakingType';


export default function DashboardPage() {
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const { showValues } = useSettingsContext();
  // 淨資產目標存在財務目標裡(trackNetWorth),首頁卡片可直接設定
  const { goals, setGoals } = useGoals();
  const netWorthGoal = netWorthGoalOf(goals)?.targetAmount ?? 0;
  const setNetWorthGoal = (v: number) => setGoals(prev => upsertNetWorthGoal(prev, v));
  const { stakingItems } = useLoanContext();
  const { assets, combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, snapshots, addCategory, updateCategory, removeCategory, addAssetItem, updateAssetItem, removeAssetItem, restoreAssetItem, reorderAssetItems, addLiability, updateLiability, removeLiability, restoreLiability, removeSnapshot, liabilities, replaceAssets } = useAssetContext();
  const { undoToast } = useToast();
  const { assetsLoading, totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, avgMonthlyExpense, avgMonthlyNetCashFlow, netWorth, momDelta, takeSnapshot } = usePortfolioSummary();
  const { loadDemoDataset, clearDemoData } = useDataActions();
  const { mode } = useRepositories();
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);

  const isDemoData = useMemo(() => isDemoAssets(assets), [assets]);
  const demoPersona = useMemo(() => (isDemoData ? detectDemoPersona(assets) : null), [isDemoData, assets]);
  const [demoDismissed, setDemoDismissed] = useState(false);

  const formatCurrency = (amount: number) => _fmt(amount, showValues);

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
    setDemoDismissed(false);
  };
  const handleApplyCategoryTemplates = () => {
    void replaceAssets([...assets, ...missingTemplateCategories.map(t => ({ ...t, updatedAt: new Date().toISOString() }))]);
  };

  const liquidAssets = useMemo(
    () => assets.find(c => c.id === 'liquid')?.items.reduce((s, i) => s + i.amount, 0) ?? 0,
    [assets],
  );
  // 現金彈藥看平均月支出(繳保費的月份不會突然變短)
  const runwayMonths = avgMonthlyExpense > 0 ? liquidAssets / avgMonthlyExpense : null;

  const alerts = useMemo(() => {
    const result: Array<{ level: 'warn' | 'info'; message: string; href: string; cta: string }> = [];
    if (assetsLoading) return result; // 雲端資料載入中，避免用空資料算出誤導性警示

    if (monthlyNetCashFlow < 0) {
      result.push({ level: 'warn', message: `本月預計現金流為負（${_fmt(monthlyNetCashFlow, showValues)}），支出超過收入`, href: '/cashflow', cta: '調整預算' });
    }

    if (runwayMonths !== null && runwayMonths < 3) {
      result.push({ level: 'warn', message: `現金彈藥僅剩 ${runwayMonths.toFixed(1)} 個月，建議補充流動資金`, href: '/cashflow', cta: '查看現金流' });
    }

    const borrowItems = stakingItems.filter(isBorrow);
    for (const item of borrowItems) {
      if (item.apy > 10) {
        result.push({ level: 'warn', message: `「${item.name}」借貸年利率 ${item.apy}%，注意資金成本`, href: '/debt', cta: '查看負債' });
      }
    }

    return result;
  }, [monthlyNetCashFlow, runwayMonths, stakingItems, showValues, assetsLoading]);

  const colorOptions = [
    { colorClass: 'bg-violet-400', bgClass: 'bg-violet-50' },
    { colorClass: 'bg-orange-400', bgClass: 'bg-orange-50' },
    { colorClass: 'bg-teal-400',   bgClass: 'bg-teal-50'   },
    { colorClass: 'bg-pink-400',   bgClass: 'bg-pink-50'   },
    { colorClass: 'bg-yellow-400', bgClass: 'bg-yellow-50' },
  ];

  const handleAddCategory = () => {
    if (!newCategoryName.trim()) return;
    const color = colorOptions[assets.length % colorOptions.length];
    addCategory({
      title: newCategoryName.trim(),
      description: newCategoryDesc.trim() || '自訂資產類別',
      colorClass: color.colorClass, bgClass: color.bgClass,
    });
    setNewCategoryName(''); setNewCategoryDesc(''); setIsAddingCategory(false);
  };
  const handleUpdateAsset = (categoryId: string, itemId: string, draft: AssetDraft) =>
    updateAssetItem(categoryId, itemId, draft);
  const handleDeleteAsset = (categoryId: string, itemId: string) => {
    const items = assets.find(c => c.id === categoryId)?.items ?? [];
    const { removed, index } = removeById(items, itemId);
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
          onClick={takeSnapshot}
          title="把今天的資產數字存成一筆紀錄，用來畫出淨值趨勢（系統每天也會自動記錄一次）"
          className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-200"
        >
          <Camera className="w-4 h-4" />
          記錄今天
        </button>
      </div>

      {isDemoData && !demoDismissed && (
        <div className="mb-6 flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4">
          <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-900">
              目前顯示的是「範例資料」{demoPersona ? `：${demoPersona.emoji} ${demoPersona.label}` : ''}
            </p>
            <p className="text-xs text-amber-700 mt-1 leading-relaxed">
              {demoPersona ? `${demoPersona.summary}。` : ''}
              所有頁面（收支、投資、負債、FIRE）都已填好同一套範例，可以先到處逛逛看看效果。
              你可以直接修改這些項目，或清除範例後開始輸入自己的資料。
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <span className="text-xs text-amber-700">換個情境看看：</span>
              <PersonaPicker size="sm" activeKey={demoPersona?.key ?? null} onPick={handleLoadDemo} />
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                onClick={() => setConfirmClearDemo(true)}
                className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 transition-colors"
              >
                清除範例，開始輸入我的資料
              </button>
              <button
                onClick={() => setDemoDismissed(true)}
                className="px-3 py-1.5 bg-white text-amber-800 border border-amber-200 text-xs font-semibold rounded-lg hover:bg-amber-100 transition-colors"
              >
                先繼續看看
              </button>
            </div>
          </div>
          <button
            onClick={() => setDemoDismissed(true)}
            className="shrink-0 p-1 text-amber-400 hover:text-amber-600 transition-colors"
            aria-label="關閉範例資料提示"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {confirmClearDemo && (
        <ClearDemoDialog
          onConfirm={opts => { clearDemoData(opts); setConfirmClearDemo(false); }}
          onCancel={() => setConfirmClearDemo(false)}
        />
      )}

      {/* 範例資料說明還開著時先不顯示入門清單(第一步同樣是「清除範例」),一次只出現一個引導 */}
      {!(isDemoData && !demoDismissed) && (
        <GettingStartedGuide isDemoData={isDemoData} onClearDemo={() => setConfirmClearDemo(true)} />
      )}

      {alerts.length > 0 && (
        <div className="mb-6 space-y-2">
          {alerts.map((alert, i) => (
            <div
              key={i}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                alert.level === 'warn'
                  ? 'bg-amber-50 border border-amber-200 text-amber-800'
                  : 'bg-indigo-50 border border-indigo-200 text-indigo-800'
              }`}
            >
              <span className="shrink-0">{alert.level === 'warn' ? '⚠️' : '💡'}</span>
              <span className="flex-1">{alert.message}</span>
              <Link
                href={alert.href}
                className="ml-2 shrink-0 text-xs font-semibold underline underline-offset-2 opacity-80 hover:opacity-100 transition-opacity"
              >
                {alert.cta}
              </Link>
            </div>
          ))}
        </div>
      )}

      <TodaySummary />

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-10">
        <div className="min-w-0 lg:col-span-6">
          <CashflowSummaryBar
            totalMonthlyIncome={totalMonthlyIncome}
            totalMonthlyExpense={totalMonthlyExpense}
            monthlyNetCashFlow={monthlyNetCashFlow}
            runwayMonths={runwayMonths}
            formatCurrency={formatCurrency}
          />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <HealthScoreCard />
        </div>
      </div>

      <div id="section-networth" className="scroll-mt-24">
      <HeroKPI
        netWorth={netWorth}
        totalAssets={totalAssets}
        totalLiabilities={totalLiabilities}
        formatCurrency={formatCurrency}
        showValues={showValues}
        netWorthGoal={netWorthGoal}
        setNetWorthGoal={setNetWorthGoal}
        monthlyNetCashFlow={avgMonthlyNetCashFlow}
        momDelta={momDelta}
      />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div id="section-assets" className="lg:col-span-2 space-y-6 scroll-mt-24">
          <div className="flex flex-wrap items-center gap-1">
            <h3 className="text-lg font-bold text-gray-900">資產分佈</h3>
            <SectionHint title="資產分佈">
              <ul className="list-disc pl-4 space-y-1">
                <li>把你擁有的東西依「類別」整理，每個類別底下可新增多個項目（例如：薪轉帳戶、定存）。</li>
                <li>點項目上的編輯圖示即可修改名稱或金額；拖曳可調整順序。</li>
                <li><b>投資</b>類別會自動加上「股票」頁的持股市值。</li>
                <li>活存、定存、理財等有利息的項目可填<b>年利率</b>，每月利息會自動計入收支頁的收入；外幣存款可選幣別，依每日匯率換算台幣。</li>
                <li>需要其他分類（如保險、退休金）可按右側「新增大類」。</li>
              </ul>
            </SectionHint>
            <button
              onClick={() => setIsAddingCategory(true)}
              className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-200"
            >
              <Plus className="w-4 h-4" />
              新增大類
            </button>
          </div>

          {isAddingCategory && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">類別名稱 *</label>
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  placeholder="例：保險、退休金"
                  className="w-full border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
                  autoFocus
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">說明（選填）</label>
                <input
                  type="text"
                  value={newCategoryDesc}
                  onChange={e => setNewCategoryDesc(e.target.value)}
                  placeholder="簡短描述此類別"
                  className="w-full border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
                />
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={handleAddCategory}
                  className="flex items-center gap-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
                >
                  <Check className="w-4 h-4" /> 新增
                </button>
                <button aria-label="取消" title="取消"
                  onClick={() => { setIsAddingCategory(false); setNewCategoryName(''); setNewCategoryDesc(''); }}
                  className="flex items-center gap-1 px-3 py-2 bg-white text-gray-500 border border-gray-200 rounded-lg text-sm hover:bg-gray-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {hasNoAssetItems && (
            <div className="bg-white border border-dashed border-indigo-200 rounded-2xl p-6 text-center">
              <p className="text-sm font-semibold text-gray-800">還沒有任何資產項目</p>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                從最常見的開始：銀行存款 → 投資 → 房子車子。不用很精確，先填大概的數字，之後隨時可以修改。
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {missingTemplateCategories.length > 0 && (
                  <button
                    onClick={handleApplyCategoryTemplates}
                    className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 transition-colors"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    建立常用類別（流動資金／投資／固定資產／應收款）
                  </button>
                )}
              </div>
              {canLoadDemo && (
                <div className="mt-5 text-left">
                  <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-gray-600 mb-2">
                    <Wand2 className="w-3.5 h-3.5 text-indigo-500" />
                    還沒準備好？先載入範例看看效果
                  </p>
                  <PersonaPicker onPick={handleLoadDemo} />
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {combinedAssets.map((category) => (
              <AssetCategoryCard
                key={category.id}
                category={category}
                showValues={showValues}
                formatCurrency={formatCurrency}
                onUpdateAsset={handleUpdateAsset}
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
            <SectionHint title="負債明細">
              <ul className="list-disc pl-4 space-y-1">
                <li>填入所有還沒還完的錢：房貸、車貸、信用卡未繳款、親友借款等。</li>
                <li>「負債」頁的分期貸款與質押借款會自動列入，不需重複填寫。</li>
                <li><b>淨資產 = 總資產 − 總負債</b>，是衡量財務狀況最重要的數字。</li>
              </ul>
            </SectionHint>
          </div>
          <LiabilitiesCard
            liabilities={combinedLiabilities}
            totalLiabilities={totalLiabilities}
            showValues={showValues}
            formatCurrency={formatCurrency}
            onUpdateLiability={handleUpdateLiability}
            onDeleteLiability={handleDeleteLiability}
            onAddLiability={handleAddLiability}
          />
        </div>
      </div>

      <ErrorBoundary>
        <NetWorthChart
          snapshots={snapshots}
          showValues={showValues}
          formatCurrency={formatCurrency}
          loading={assetsLoading}
          previewSnapshots={previewSnapshots}
        />
      </ErrorBoundary>
      {/* 每日紀錄(預設收合)緊接在走勢圖下方:點任一天看細項 */}
      <div className="mb-8 -mt-2">
        <SnapshotTable
          snapshots={snapshots}
          showValues={showValues}
          takeSnapshot={takeSnapshot}
          onDelete={removeSnapshot}
          loading={assetsLoading}
        />
      </div>

      <ErrorBoundary>
        <AssetAllocationChart
          combinedAssets={combinedAssets}
          totalAssets={totalAssets}
          showValues={showValues}
        />
      </ErrorBoundary>

      <div id="section-goals" className="scroll-mt-24">
        <FinancialGoals />
      </div>

    </div>
  );
}
