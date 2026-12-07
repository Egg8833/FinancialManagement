"use client";
import { useMemo, useState } from 'react';
import { BarChart2 } from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import type { StockItem } from '../../types';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useHistoryBars } from '../../hooks/useHistoryBars';
import { buildPortfolioSeries } from '../../lib/portfolioSeries';

type TimeRange = '1W' | '1M' | '3M' | '6M' | '1Y';

const RANGES: { key: TimeRange; label: string; days: number }[] = [
  { key: '1W', label: '每日', days: 7 },
  { key: '1M', label: '1月', days: 30 },
  { key: '3M', label: '3月', days: 90 },
  { key: '6M', label: '6月', days: 180 },
  { key: '1Y', label: '1年', days: 365 },
];

export function PortfolioTrendChart({ stockItems, usdToTwd }: { stockItems: StockItem[]; usdToTwd: number }) {
  const f = useMoneyFormat();
  const [range, setRange] = useState<TimeRange>('1M');
  const days = RANGES.find(r => r.key === range)!.days;
  const { bars, loading, error: fetchError } = useHistoryBars(stockItems.map(i => i.symbol), days);
  const error = fetchError ? '無法載入歷史數據' : null;

  const chartData = useMemo(
    () => buildPortfolioSeries(stockItems, bars, usdToTwd),
    [stockItems, bars, usdToTwd],
  );
  const changeInfo = useMemo(() => {
    if (chartData.length < 2) return null;
    const first = chartData[0].value, last = chartData[chartData.length - 1].value;
    const diff = last - first;
    return { value: diff, pct: first > 0 ? (diff / first) * 100 : 0 };
  }, [chartData]);

  const isPositive = !changeInfo || changeInfo.value >= 0;
  const lineColor = isPositive ? '#6366f1' : '#10b981';

  const formatXTick = (d: string) => {
    const dt = new Date(d);
    if (range === '1W' || range === '1M') return `${dt.getMonth() + 1}/${dt.getDate()}`;
    if (range === '3M') return `${dt.getMonth() + 1}月`;
    return `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
  };

  const formatYTick = (v: number) => f.wan(v, 0);

  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 mt-6 overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap gap-3 justify-between items-center">
        <div>
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-indigo-500" />
            <h3 className="font-bold text-gray-900">證券資產趨勢圖</h3>
          </div>
          {changeInfo && (
            <p className={`text-sm font-medium mt-0.5 ${isPositive ? 'text-rose-500' : 'text-emerald-500'}`}>
              {f.signed(changeInfo.value)} TWD
              <span className="ml-1 opacity-75">({isPositive ? '+' : ''}{changeInfo.pct.toFixed(2)}%)</span>
            </p>
          )}
        </div>
        <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-medium">
          {RANGES.map(r => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`px-3 py-1.5 transition-colors ${range === r.key ? 'bg-indigo-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-6">
        {loading && (
          <div className="h-64 flex items-center justify-center">
            <div className="text-sm text-gray-400 animate-pulse">載入歷史數據中...</div>
          </div>
        )}
        {!loading && error && (
          <div className="h-64 flex items-center justify-center">
            <div className="text-sm text-rose-400">{error}</div>
          </div>
        )}
        {!loading && !error && chartData.length === 0 && (
          <div className="h-64 flex items-center justify-center">
            <div className="text-sm text-gray-400">尚無歷史數據，請新增持有標的與購買日期</div>
          </div>
        )}
        {!loading && !error && chartData.length > 0 && (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="pgGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={lineColor} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={lineColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatXTick}
                tick={{ fontSize: 11, fill: '#9ca3af' }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tickFormatter={formatYTick}
                tick={{ fontSize: 11, fill: '#9ca3af' }}
                axisLine={false}
                tickLine={false}
                width={55}
              />
              <Tooltip
                formatter={(v) => [`NT$${f.num(Number(v))}`, '投資組合市值']}
                labelFormatter={(label) => String(label)}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #e5e7eb',
                  fontSize: '12px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={lineColor}
                strokeWidth={2}
                fill="url(#pgGrad)"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: lineColor }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
