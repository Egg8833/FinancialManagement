'use client';

import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Sparkles } from 'lucide-react';
import { useSettingsContext } from '../context/SettingsContext';
import { useStockContext } from '../context/StockContext';
import type { DividendRecord } from '../types';
import { localDateStr } from '../lib/dateUtils';
import { isUSDPosition } from '../lib/stockCalc';
import { mergeDividendHistory, projectDividends } from '../lib/upcomingDividends';
import { useUpcomingDividends } from '../hooks/useUpcomingDividends';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const MONTH_NAMES = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];

type MonthEntry = {
  month: number;
  name: string;
  total: number;      // actual confirmed TWD
  predicted: number;  // predicted TWD
  records: DividendRecord[];
  predictedItems: { symbol: string; amount: number; exDate: string; announced: boolean }[];
};

/** 日曆最遠推估到幾個月後 */
const MAX_HORIZON_MONTHS = 36;

export function DividendCalendar() {
  const { usdToTwd } = useSettingsContext();
  const f = useMoneyFormat();
  const { dividendRecords, stockItems, stockQuotes } = useStockContext();
  const today = localDateStr();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const [viewYear, setViewYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);

  const upcoming = useUpcomingDividends(stockItems.map(s => s.symbol));

  // 目前持股(同代號各證券戶加總)未來每一次配息的推估:與績效頁「下次配息」同一套邏輯,
  // 以市場除息資料推算(不論何時買進),金額 = 每股配息 × 目前股數
  const projections = useMemo(() => {
    const horizon = Math.min(MAX_HORIZON_MONTHS, (viewYear - currentYear) * 12 + (12 - currentMonth) + 1);
    if (horizon <= 0) return [];
    const shares = new Map<string, number>();
    for (const s of stockItems) shares.set(s.symbol, (shares.get(s.symbol) ?? 0) + s.shares);
    return [...shares].flatMap(([symbol, n]) => {
      const currency: 'TWD' | 'USD' = isUSDPosition(symbol, stockQuotes[symbol]) ? 'USD' : 'TWD';
      const history = mergeDividendHistory(symbol, upcoming.history[symbol], dividendRecords);
      return projectDividends(symbol, n, currency, history, upcoming.announced[symbol], today, horizon);
    });
  }, [stockItems, stockQuotes, dividendRecords, upcoming, viewYear, currentYear, currentMonth, today]);

  const monthlyData = useMemo<MonthEntry[]>(() => {
    return MONTH_NAMES.map((name, i) => {
      const month = i + 1;
      const ym = `${viewYear}-${String(month).padStart(2, '0')}`;
      // 已確認(已除息)的紀錄
      const records = dividendRecords.filter(r => r.date.startsWith(ym));
      const total = Math.round(records.reduce((sum, r) => {
        if (r.type === 'stock') return sum; // 配股不計金額
        const amt = r.dividendPerShare * r.shares;
        return sum + (r.currency === 'USD' ? amt * usdToTwd : amt);
      }, 0));

      // 推估:該月尚無該代號已確認紀錄者
      const confirmedSymbols = new Set(records.map(r => r.symbol));
      const predictedItems = projections
        .filter(p => p.exDate.startsWith(ym) && p.amount !== null && !confirmedSymbols.has(p.symbol))
        .map(p => ({
          symbol: p.symbol,
          exDate: p.exDate,
          announced: p.status === 'announced',
          amount: Math.round(p.amount! * (p.currency === 'USD' ? usdToTwd : 1)),
        }));
      const predicted = predictedItems.reduce((s, p) => s + p.amount, 0);

      return { month, name, total, predicted, records, predictedItems };
    });
  }, [dividendRecords, projections, viewYear, usdToTwd]);

  const annualConfirmed = monthlyData.reduce((s, m) => s + m.total, 0);
  const annualPredicted = monthlyData.reduce((s, m) => s + m.predicted, 0);
  const annualTotal = annualConfirmed + annualPredicted;
  const maxMonthly = Math.max(...monthlyData.map(m => m.total + m.predicted), 1);

  const selectedData = selectedMonth !== null ? monthlyData[selectedMonth - 1] : null;

  const stockBreakdown = useMemo(() => {
    if (!selectedData) return [];
    const bySymbol: Record<string, { symbol: string; total: number; count: number }> = {};
    for (const r of selectedData.records) {
      if (r.type === 'stock') continue;
      if (!bySymbol[r.symbol]) bySymbol[r.symbol] = { symbol: r.symbol, total: 0, count: 0 };
      const amt = r.dividendPerShare * r.shares;
      bySymbol[r.symbol].total += r.currency === 'USD' ? amt * usdToTwd : amt;
      bySymbol[r.symbol].count += 1;
    }
    return Object.values(bySymbol).sort((a, b) => b.total - a.total);
  }, [selectedData, usdToTwd]);

  if (dividendRecords.length === 0 && stockItems.length === 0) return null;

  const monthsWithIncome = monthlyData.filter(m => m.total > 0).length;
  const monthsWithPrediction = monthlyData.filter(m => m.predicted > 0).length;

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-emerald-500" />
          <h3 className="font-bold text-gray-900">股利日曆</h3>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => { setViewYear(v => v - 1); setSelectedMonth(null); }} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
            <ChevronLeft className="w-4 h-4 text-gray-500" />
          </button>
          <span className="text-sm font-bold text-gray-700 w-16 text-center">{viewYear} 年</span>
          <button
            onClick={() => { setViewYear(v => v + 1); setSelectedMonth(null); }}
            className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ChevronRight className="w-4 h-4 text-gray-500" />
          </button>
        </div>
      </div>

      {/* Annual summary */}
      {annualTotal > 0 && (
        <div className="flex items-center flex-wrap gap-x-6 gap-y-3 mb-5 p-4 bg-emerald-50 rounded-xl">
          <div>
            <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-0.5">年度預估股利</p>
            <p className="text-2xl font-black text-emerald-700">NT${f.num(annualTotal)}</p>
            {annualPredicted > 0 && (
              <p className="text-[10px] text-emerald-500 mt-0.5">
                含預測 NT${f.num(annualPredicted)}
              </p>
            )}
          </div>
          <div className="h-10 w-px bg-emerald-200" />
          <div>
            <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-0.5">已確認</p>
            <p className="text-lg font-bold text-emerald-700">NT${f.num(annualConfirmed)}</p>
          </div>
          <div className="h-10 w-px bg-emerald-200" />
          <div>
            <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-0.5">已發放月份</p>
            <p className="text-lg font-bold text-emerald-700">{monthsWithIncome} 月</p>
          </div>
          {monthsWithPrediction > 0 && (
            <>
              <div className="h-10 w-px bg-emerald-200" />
              <div>
                <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-0.5">預測月份</p>
                <p className="text-lg font-bold text-teal-600">{monthsWithPrediction} 月</p>
              </div>
            </>
          )}
        </div>
      )}

      {/* 12-month heatmap grid */}
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {monthlyData.map(({ month, name, total, predicted }) => {
          const combined = total + predicted;
          const isPredicted = predicted > 0 && total === 0;
          const intensity = combined > 0 ? Math.max(0.12, combined / maxMonthly) : 0;
          const isSelected = selectedMonth === month;
          const isCurrentMonth = viewYear === currentYear && month === currentMonth;
          const isPast = viewYear < currentYear || (viewYear === currentYear && month < currentMonth);

          return (
            <button
              key={month}
              onClick={() => setSelectedMonth(isSelected ? null : month)}
              className={`relative rounded-xl p-3 text-left transition-all duration-150 ${
                isSelected ? 'ring-2 ring-emerald-500 shadow-md scale-[1.02]' : 'hover:shadow-sm hover:scale-[1.01]'
              } ${isPredicted ? 'border border-dashed border-emerald-300' : ''}`}
              style={{
                backgroundColor: combined > 0
                  ? `rgba(16, 185, 129, ${isPredicted ? 0.04 + intensity * 0.18 : 0.07 + intensity * 0.35})`
                  : isPast ? 'var(--color-gray-100, #f3f4f6)' : 'var(--color-gray-50, #f9fafb)',
              }}
            >
              {isCurrentMonth && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500" />
              )}
              {isPredicted && (
                <Sparkles className="absolute top-1.5 right-1.5 w-3 h-3 text-teal-400" />
              )}
              <p className={`text-xs font-bold mb-1 ${isCurrentMonth ? 'text-indigo-600' : isPast && combined === 0 ? 'text-gray-300' : 'text-gray-500'}`}>
                {name}
              </p>
              <p className={`text-sm font-black leading-tight ${
                total > 0 ? 'text-emerald-700'
                : predicted > 0 ? 'text-teal-500'
                : 'text-gray-300'
              }`}>
                {combined > 0
                  ? !f.show ? '****' : combined >= 10000
                    ? `${(combined / 10000).toFixed(1)}萬`
                    : `${(combined / 1000).toFixed(0)}K`
                  : '—'}
              </p>
              {isPredicted && (
                <p className="text-[9px] text-teal-400 font-bold mt-0.5">預測</p>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-3 text-[10px] text-gray-400">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-emerald-400/60" />
          <span>已確認</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded border border-dashed border-emerald-300 bg-emerald-50" />
          <Sparkles className="w-2.5 h-2.5 text-teal-400" />
          <span>預測（依去年同期除息推算；標「已公告」者取自證交所／櫃買中心）</span>
        </div>
      </div>

      {/* Month detail panel */}
      {selectedData && (selectedData.total > 0 || selectedData.predicted > 0) && (
        <div className="mt-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
            {viewYear}/{selectedMonth} 詳細明細
          </p>
          {/* Confirmed records */}
          {stockBreakdown.length > 0 && (
            <div className="space-y-2 mb-3">
              {stockBreakdown.map(({ symbol, total, count }) => (
                <div key={symbol} className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">{symbol}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-400">{count} 筆</span>
                    <span className="text-sm font-bold text-emerald-700 w-28 text-right">
                      NT${f.num(total)}
                    </span>
                  </div>
                </div>
              ))}
              <div className="border-t border-gray-200 pt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-gray-600">已確認合計</span>
                <span className="text-sm font-black text-emerald-700">NT${f.num(selectedData.total)}</span>
              </div>
            </div>
          )}
          {/* Predicted items */}
          {selectedData.predictedItems.length > 0 && (
            <div className="border-t border-dashed border-teal-200 pt-3 space-y-2">
              <p className="text-[10px] text-teal-500 font-bold flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> 預測（以目前持股 × 每股配息估算）
              </p>
              {selectedData.predictedItems.map(({ symbol, amount, exDate, announced }) => (
                <div key={symbol} className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">
                    {symbol}
                    <span className="ml-2 text-[11px] text-gray-400 tabular-nums">{Number(exDate.slice(5, 7))}/{Number(exDate.slice(8, 10))} 除息</span>
                    {announced && <span className="ml-1.5 px-1 py-px rounded text-[9px] font-bold bg-indigo-100 text-indigo-600">已公告</span>}
                  </span>
                  <span className="font-bold text-teal-600 w-28 text-right">
                    ≈ NT${f.num(amount)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-teal-600">預測合計</span>
                <span className="text-sm font-black text-teal-600">≈ NT${f.num(selectedData.predicted)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {annualTotal === 0 && (
        <p className="text-center text-xs text-gray-400 py-4">
          尚無股利記錄。請至「績效」分頁新增或同步股利資料。
        </p>
      )}
    </div>
  );
}
