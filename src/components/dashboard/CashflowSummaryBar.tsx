"use client";
import { memo } from 'react';
import { TrendingUp, TrendingDown, Wallet, Shield } from 'lucide-react';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

export const CashflowSummaryBar = memo(function CashflowSummaryBar({
  totalMonthlyIncome,
  totalMonthlyExpense,
  monthlyNetCashFlow,
  runwayMonths,
}: {
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  runwayMonths: number | null;
}) {
  const fmt = useMoneyFormat();
  return (
    // 手機 2×2 格,平板以上一列;避免四欄在窄螢幕撐出水平捲動
    <div className="w-full lg:w-auto lg:flex-1 min-w-0 bg-white border border-gray-100 rounded-2xl p-4 grid grid-cols-2 gap-4 md:flex md:items-center md:justify-between shadow-sm">
      <div className="flex items-center gap-3 min-w-0">
        <div className="bg-rose-50 p-2 rounded-lg text-rose-600">
          <TrendingUp className="w-5 h-5" />
        </div>
        <div>
          <p className="text-xs text-gray-500 font-medium">本月收入</p>
          <p className="font-bold text-gray-900">{fmt.money(totalMonthlyIncome)}</p>
        </div>
      </div>
      <div className="hidden md:block h-8 w-px bg-gray-100" />
      <div className="flex items-center gap-3 min-w-0">
        <div className="bg-emerald-50 p-2 rounded-lg text-emerald-600">
          <TrendingDown className="w-5 h-5" />
        </div>
        <div>
          <p className="text-xs text-gray-500 font-medium">本月支出</p>
          <p className="font-bold text-gray-900">{fmt.money(totalMonthlyExpense)}</p>
        </div>
      </div>
      <div className="hidden md:block h-8 w-px bg-gray-100" />
      <div className="flex items-center gap-3 min-w-0">
        <div className={`p-2 rounded-lg ${monthlyNetCashFlow >= 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
          <Wallet className="w-5 h-5" />
        </div>
        <div>
          <p className="text-xs text-gray-500 font-medium">本月結餘</p>
          <p className={`font-bold ${monthlyNetCashFlow >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{fmt.money(monthlyNetCashFlow)}</p>
        </div>
      </div>
      <div className="hidden md:block h-8 w-px bg-gray-100" />
      <div className="flex items-center gap-3 min-w-0">
        <div className={`p-2 rounded-lg ${
          runwayMonths === null ? 'bg-gray-50 text-gray-400'
          : runwayMonths >= 6 ? 'bg-emerald-50 text-emerald-600'
          : runwayMonths >= 3 ? 'bg-amber-50 text-amber-600'
          : 'bg-rose-50 text-rose-600'
        }`}>
          <Shield className="w-5 h-5" />
        </div>
        <div>
          <p className="text-xs text-gray-500 font-medium">緊急預備金</p>
          <p className={`font-bold ${
            runwayMonths === null ? 'text-gray-400'
            : runwayMonths >= 6 ? 'text-emerald-600'
            : runwayMonths >= 3 ? 'text-amber-600'
            : 'text-rose-600'
          }`}>
            {runwayMonths !== null ? `${runwayMonths.toFixed(1)} 個月` : '—'}
          </p>
          <p className="text-[10px] text-gray-400">可支撐的生活費</p>
        </div>
      </div>
    </div>
  );
});
