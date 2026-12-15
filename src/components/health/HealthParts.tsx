"use client";

import Link from 'next/link';
import { Heart, PiggyBank, ShieldCheck, CreditCard, TrendingUp, PieChart, BarChart2, Target, ArrowRight, type LucideIcon } from 'lucide-react';
import type { HealthScoreResult, MetricResult } from '../../lib/healthScore';
import { primaryButton, secondaryButton } from '../ui/Field';
import type { HealthAction } from '../../lib/healthActions';

export const GRADE_BG: Record<HealthScoreResult['grade'], string> = {
  '優秀': 'from-emerald-400 via-teal-500 to-cyan-600',
  '良好': 'from-blue-500 via-indigo-500 to-violet-600',
  '普通': 'from-amber-400 via-orange-400 to-amber-500',
  '警示': 'from-orange-500 via-rose-500 to-pink-600',
  '危險': 'from-red-600 via-rose-700 to-red-800',
};

const METRIC_ICON: Record<string, LucideIcon> = {
  savings: PiggyBank,
  liquidity: ShieldCheck,
  debt: CreditCard,
  investment: TrendingUp,
  concentration: PieChart,
  growth: BarChart2,
};

export function CircularScore({ score }: { score: number }) {
  const r = 54;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - score / 100);
  return (
    <div className="relative w-40 h-40 md:w-52 md:h-52 shrink-0">
      <svg width="100%" height="100%" viewBox="0 0 160 160" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="80" cy="80" r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="14" />
        <circle
          cx="80" cy="80" r={r} fill="none"
          stroke="white" strokeWidth="14" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-black text-white leading-none">{score}</span>
        <span className="text-white/60 text-xs mt-0.5">/ 100</span>
      </div>
    </div>
  );
}

const METRIC_ACCENT: Record<string, { iconBg: string; iconText: string; bar: string; stripe: string }> = {
  savings:    { iconBg: 'bg-emerald-50', iconText: 'text-emerald-600', bar: 'bg-emerald-500', stripe: 'bg-emerald-400' },
  liquidity:  { iconBg: 'bg-sky-50',     iconText: 'text-sky-600',     bar: 'bg-sky-500',     stripe: 'bg-sky-400' },
  debt:       { iconBg: 'bg-rose-50',    iconText: 'text-rose-500',    bar: 'bg-rose-500',    stripe: 'bg-rose-400' },
  investment: { iconBg: 'bg-violet-50',  iconText: 'text-violet-600',  bar: 'bg-violet-500',  stripe: 'bg-violet-400' },
  growth:     { iconBg: 'bg-teal-50',    iconText: 'text-teal-600',    bar: 'bg-teal-500',    stripe: 'bg-teal-400' },
};

const DEFAULT_ACCENT = { iconBg: 'bg-gray-50', iconText: 'text-gray-500', bar: 'bg-gray-400', stripe: 'bg-gray-300' };

export function MetricCard({ metric }: { metric: MetricResult }) {
  const Icon = METRIC_ICON[metric.key] ?? Heart;
  const accent = METRIC_ACCENT[metric.key] ?? DEFAULT_ACCENT;

  const scoreColor =
    metric.score >= 75 ? 'text-emerald-600' :
    metric.score >= 60 ? 'text-blue-600' :
    metric.score >= 40 ? 'text-amber-600' : 'text-rose-500';

  const displayValue = (() => {
    if (metric.key === 'savings' || metric.key === 'debt' || metric.key === 'investment') {
      return `${(metric.rawValue * 100).toFixed(1)}%`;
    }
    if (metric.key === 'liquidity') return `${metric.rawValue.toFixed(1)} 個月`;
    return metric.rawValue >= 2 ? `比較最近 ${metric.rawValue} 個月` : '資料累積中';
  })();

  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
      {/* 頂部色條：各指標固定色 */}
      <div className={`h-1 w-full ${accent.stripe}`} />
      <div className="p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className={`p-2.5 ${accent.iconBg} rounded-xl ${accent.iconText} shrink-0`}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-gray-800">{metric.label}</p>
            <p className="text-xs text-gray-400">{metric.benchmark}</p>
          </div>
          <span className={`text-xl font-black ${scoreColor} shrink-0`}>{metric.score}</span>
        </div>
        <div className="relative h-2.5 bg-gray-100 rounded-full overflow-hidden mb-2">
          <div
            className={`absolute left-0 top-0 h-full rounded-full transition-all duration-700 ${accent.bar}`}
            style={{ width: `${metric.score}%` }}
          />
        </div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-gray-400">當前：{displayValue}{metric.detail && `・${metric.detail}`}</span>
          <span className={`font-semibold ${scoreColor}`}>{metric.score} / 100</span>
        </div>
        {metric.advice && (
          <p className="text-xs text-orange-600 bg-orange-50 rounded-lg px-3 py-2 mt-3">{metric.advice}</p>
        )}
      </div>
    </div>
  );
}

/** 升級行動計畫:各指標達到滿分所需的金額與預估加分 */
export function ActionPlan({ items, showValues }: { items: HealthAction[]; showValues: boolean }) {
  if (items.length === 0) return null;
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm mt-8">
      <div className="flex items-center gap-2 mb-5">
        <Target className="w-5 h-5 text-indigo-500" />
        <h2 className="text-lg font-bold text-gray-900">升級行動計畫</h2>
        <span className="text-sm text-gray-400 hidden sm:inline">— 照順序一步一步做</span>
      </div>
      <ol className="space-y-3">
        {items.map((item, idx) => {
          const Icon = METRIC_ICON[item.key] ?? Heart;
          return (
            <li key={`${item.key}-${idx}`} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl bg-gray-50 border border-gray-100">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="p-2 bg-white rounded-lg shadow-sm shrink-0">
                  <Icon className="w-4 h-4 text-gray-500" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-indigo-600">第 {idx + 1} 步</span>
                    <span className="text-sm font-bold text-gray-800">{item.label}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                      item.priority === '高' ? 'bg-red-100 text-red-600' :
                      item.priority === '中' ? 'bg-amber-100 text-amber-600' :
                      'bg-gray-100 text-gray-500'
                    }`}>{item.priority}優先</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-0.5 flex-wrap">
                    <span>{item.current}</span>
                    <ArrowRight className="w-3 h-3" />
                    <span className="text-indigo-500 font-medium">{item.target}</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">{item.reason}</p>
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-6 shrink-0">
                <div className="sm:text-right">
                  <p className="text-xs text-gray-400">{item.action}</p>
                  <p className="text-base font-black text-gray-900">
                    {showValues ? <>{item.isMonthly ? '每月 ' : ''}NT${Math.round(item.amount).toLocaleString()}</> : '****'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-400 whitespace-nowrap">總分提升</p>
                  <p className="text-base font-black text-emerald-600 whitespace-nowrap">+{item.scoreGain} 分</p>
                </div>
                <Link
                  href={item.href}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {item.ctaLabel} <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-gray-400 mt-4">
        * 分數提升為單項改善後的估算，實際分數以當時全部指標加權計算為準。
      </p>
    </div>
  );
}

const MISSING_LINK: Record<string, string> = { 資產: '/#section-assets', 每月收入: '/cashflow', 每月支出: '/cashflow', 更多支出項目: '/cashflow' };

/** 資料還不夠算分時:列出缺什麼、去哪裡填,不顯示沒有意義的分數 */
export function MissingData({ missing }: { missing: string[] }) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 sm:p-8 shadow-sm text-center">
      <div className="mx-auto mb-4 w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
        <Heart className="w-6 h-6" />
      </div>
      <h2 className="text-lg font-bold text-gray-900">再填 {missing.length} 項就能算出分數</h2>
      <p className="text-sm text-gray-500 mt-1">資料不完整時算出來的分數不準，所以先不顯示。</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {missing.map((m, i) => (
          <Link key={m} href={MISSING_LINK[m] ?? '/'} className={i === 0 ? primaryButton : secondaryButton}>
            填寫{m} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        ))}
      </div>
    </div>
  );
}
