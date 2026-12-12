"use client";

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { usePortfolioSummary } from '../../../context/AppContext';
import { useAssetContext } from '../../../context/AssetContext';
import { useSettingsContext } from '../../../context/SettingsContext';
import { calculateHealthScore, spansRuleChange } from '../../../lib/healthScore';
import { buildHealthActions } from '../../../lib/healthActions';
import { Skeleton, ChartSkeleton } from '../../../components/ui/Skeleton';
import { PageIntro } from '../../../components/ui/PageIntro';
import { Term } from '../../../components/ui/Term';
import { GRADE_BG, CircularScore, MetricCard, ActionPlan, MissingData } from '../../../components/health/HealthParts';

// 圖表(recharts)延後載入,縮小首次載入的 JS
const HealthScoreTrendChart = dynamic(
  () => import('../../../components/HealthScoreTrendChart').then(m => ({ default: m.HealthScoreTrendChart })),
  { loading: () => <ChartSkeleton height="h-44" />, ssr: false }
);

export default function HealthPage() {
  const { showValues } = useSettingsContext();
  const { totalAssets, totalLiabilities, assets, combinedAssets, snapshots } = useAssetContext();
  // 健康分數看長期體質:用平均每月收支(保費平攤、一次性取近 12 個月平均)
  const { avgMonthlyIncome: totalMonthlyIncome, avgMonthlyExpense: totalMonthlyExpense, avgMonthlyNetCashFlow: monthlyNetCashFlow, monthlyPrincipalRepaid, monthlyDebtPayment, topStock, assetsLoading } = usePortfolioSummary();

  const liquidAssets = assets.find(c => c.id === 'liquid')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
  const investmentAssets = combinedAssets.find(c => c.id === 'investment')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;

  const result = calculateHealthScore({
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    totalAssets, totalLiabilities, liquidAssets, investmentAssets, snapshots,
    monthlyPrincipalRepaid, monthlyDebtPayment, topStock,
  });

  const actionItems = useMemo(() => buildHealthActions({
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, monthlyPrincipalRepaid,
    totalAssets, totalLiabilities, liquidAssets, investmentAssets, topStock,
    debtMetric: result.metrics.find(m => m.key === 'debt'),
  }), [liquidAssets, totalMonthlyExpense, totalLiabilities, totalAssets, investmentAssets, totalMonthlyIncome, monthlyNetCashFlow, monthlyPrincipalRepaid, topStock, result.metrics]);

  const today = new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' });

  // 健康分數趨勢資料（近 30 筆快照）
  const scored = snapshots.filter(s => s.healthScore !== undefined).slice(-30);
  const scoreTrend = scored
    .map(s => ({
      date: s.date.slice(5), // MM-DD
      score: s.healthScore!,
    }));

  const hasScoreTrend = scoreTrend.length >= 2;

  // 雲端資料載入中：所有 hooks 已呼叫完畢，這裡才決定渲染 skeleton 而非誤導性的評分結果
  if (assetsLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 rounded-3xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">財務健康評分</h1>
        <p className="text-sm text-gray-500 mt-1">根據你的財務資料自動計算，更新於 {today}</p>
        <p className="text-xs text-gray-400 mt-1">評分與建議僅依一般理財原則計算，供自我檢視參考，不構成投資或財務建議。</p>
      </div>

      <PageIntro
        id="health"
        title="分數怎麼來的？"
        points={[
          <>收支以<b>平均每月</b>計算（年繳保費平攤到 12 個月、年終等一次性收支取近 12 個月平均），不會因為某個月剛好繳保費而跳動。</>,
          <>依你的 <Term k="儲蓄率" />、<Term k="緊急預備金" />、負債比、投資配置與淨資產趨勢綜合計分，滿分 100。</>,
          <>投資不是越多越好：占總資產超過 80%，或單一個股占投資超過 30%（<Term k="集中度" />）就會扣分；ETF 本身已分散，不算單一個股。</>,
          <>每個項目都會列出「怎麼做可以加分」，照著做就能一步步改善。</>,
          <>分數每天隨快照記錄，可以在趨勢圖看到自己的進步。</>,
        ]}
        tip="資料越完整分數越準：記得先在首頁填資產負債、在收支頁填每月收支。"
      />

      {result.missing.length > 0 ? <MissingData missing={result.missing} /> : <>
      {/* 頂部評分卡 */}
      <div className={`relative rounded-3xl p-8 mb-8 bg-gradient-to-br ${GRADE_BG[result.grade]} text-white shadow-xl overflow-hidden`}>
        {/* 裝飾背景圓 */}
        <div className="absolute -top-12 -right-12 w-52 h-52 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute -bottom-16 -left-8 w-64 h-64 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute top-6 right-28 w-20 h-20 rounded-full bg-white/5 pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row items-center gap-8">
          <CircularScore score={result.totalScore} />
          <div className="flex-1 text-center sm:text-left">
            <p className="text-white/60 text-xs font-bold uppercase tracking-widest mb-1">整體財務健康</p>
            <p className="text-5xl font-black mb-2 leading-none">{result.grade}</p>
            <p className="text-white/80 text-sm max-w-xs mb-5">
              {result.totalScore >= 75
                ? '你的財務狀況良好，持續保持良好習慣。'
                : result.totalScore >= 60
                ? '財務狀況尚可，部分指標有改善空間。'
                : '有幾項財務指標需要優先關注，請查看下方建議。'}
            </p>
            <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
              {result.metrics.map(m => (
                <span
                  key={m.key}
                  className="bg-white/15 backdrop-blur-sm rounded-full px-3 py-1 text-xs font-semibold text-white/90 border border-white/10"
                >
                  {m.label} · {m.score}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 健康分數趨勢圖 */}
      {hasScoreTrend && (
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm mb-8">
          <h2 className="text-base font-bold text-gray-900 mb-4">健康分數歷史趨勢</h2>
          <HealthScoreTrendChart data={scoreTrend} />
          <p className="text-xs text-gray-400 mt-2 text-center">每日自動快照時記錄，顯示最近 {scoreTrend.length} 筆{spansRuleChange(scored.map(s => s.date)) && '。這段期間評分加入了投資集中度，前後分數不能直接比較'}</p>
        </div>
      )}

      {/* 各指標卡片 */}
      <h2 className="text-lg font-bold text-gray-900 mb-4">各項指標詳情</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {result.metrics.map(metric => (
          <MetricCard key={metric.key} metric={metric} />
        ))}
      </div>

      <ActionPlan items={actionItems} showValues={showValues} />
      </>}
    </>
  );
}
