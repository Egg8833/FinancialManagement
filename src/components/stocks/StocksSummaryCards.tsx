"use client";
import { TrendingUp, Activity } from 'lucide-react';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

/** 股票頁頂端三張統計卡:總市值、今日損益、累計損益(含息、扣稅費) */
export function StocksSummaryCards({
  totalValueTWD, todayChangeTWD, totalProfitTWD, profitPercent,
  totalDividendsTWD, totalReturnTWD, totalReturnPct, sellCostsTWD,
}: {
  totalValueTWD: number;
  todayChangeTWD: number;
  totalProfitTWD: number;
  profitPercent: number;
  totalDividendsTWD: number;
  totalReturnTWD: number;
  totalReturnPct: number;
  sellCostsTWD: number;
}) {
  const f = useMoneyFormat();
  return (
  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
    <div className="bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-2xl p-6 shadow-lg text-white">
      <div className="flex items-center gap-2 mb-2 opacity-80">
        <Activity className="w-5 h-5" />
        <span className="font-medium">股票總市值 (TWD)</span>
      </div>
      <h2 className="text-4xl font-bold">{f.num(totalValueTWD)}</h2>
    </div>
    <div className="bg-white rounded-2xl p-6 shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100">
      <div className="flex items-center gap-2 text-gray-500 mb-2">
        <TrendingUp className={`w-5 h-5 ${todayChangeTWD >= 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
        <span className="font-medium">今日整體損益</span>
      </div>
      <h2 className={`text-3xl font-bold ${todayChangeTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
        {f.signed(todayChangeTWD)}
      </h2>
    </div>
    <div className="bg-white rounded-2xl p-6 shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100">
      <div className="flex items-center gap-2 text-gray-500 mb-2">
        <TrendingUp className={`w-5 h-5 ${totalProfitTWD >= 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
        <span className="font-medium">累計總損益 (TWD)</span>
      </div>
      <h2 className={`text-3xl font-bold ${totalProfitTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
        {f.signed(totalProfitTWD)}
      </h2>
      <p className={`text-sm font-medium mt-1 ${totalProfitTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
        {totalProfitTWD >= 0 ? '+' : ''}{profitPercent.toFixed(2)}%
      </p>
      <div className="mt-3 pt-3 border-t border-gray-100 space-y-1 text-xs text-gray-500 tabular-nums">
        {totalDividendsTWD > 0 && (
          <p className="flex justify-between">
            <span>含息總報酬（股利 {f.num(totalDividendsTWD)}）</span>
            <span className={`font-semibold ${totalReturnTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {f.signed(totalReturnTWD)}（{totalReturnPct >= 0 ? '+' : ''}{totalReturnPct.toFixed(2)}%）
            </span>
          </p>
        )}
        <p className="flex justify-between" title="手續費 0.1425%（未折扣）＋證交稅（個股 0.3%、ETF 0.1%）；美股以 0 計">
          <span>若全部賣出（扣稅費 {f.num(sellCostsTWD)}）</span>
          <span className={`font-semibold ${totalProfitTWD - sellCostsTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {f.signed(totalProfitTWD - sellCostsTWD)}
          </span>
        </p>
      </div>
    </div>
  </div>
  );
}
