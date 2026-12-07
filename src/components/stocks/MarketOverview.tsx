"use client";

import { useMemo, useState } from 'react';
import { ChevronDown, LineChart as LineChartIcon } from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Legend,
} from 'recharts';
import type { StockItem, StockQuote } from '../../types';
import { MARKET_INDICES, quoteChangePoints, toReturnSeries, type MarketIndexSymbol } from '../../lib/marketIndex';
import { buildPortfolioSeries } from '../../lib/portfolioSeries';
import { useHistoryBars } from '../../hooks/useHistoryBars';
import { useStickyState } from '../../hooks/useStickyState';

const RANGES = [
  { key: '1M', label: '1月', days: 30 },
  { key: '3M', label: '3月', days: 90 },
  { key: '6M', label: '6月', days: 180 },
  { key: '1Y', label: '1年', days: 365 },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

const fmtPts = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedPct = (n: number, digits = 2) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
// 台股慣例:漲紅跌綠
const upDown = (n: number) => (n > 0 ? 'text-rose-600' : n < 0 ? 'text-emerald-600' : 'text-gray-500');

const INDEX_COLOR = '#f59e0b';
const PORTFOLIO_COLOR = '#6366f1';

/** 投資追蹤頁:大盤指數點數、漲跌,與「目前持股組合」的區間報酬比較 */
export function MarketOverview({ marketQuotes, stockItems, usdToTwd }: {
  marketQuotes: Record<string, StockQuote>;
  stockItems: StockItem[];
  usdToTwd: number;
}) {
  const [stored, setSelected] = useStickyState<MarketIndexSymbol>('^TWII', 'compass-market-index');
  // 記住的代號若已不在清單中(例如之後調整了追蹤指數),退回台股加權
  const selected: MarketIndexSymbol = MARKET_INDICES.some(i => i.symbol === stored) ? stored : '^TWII';
  const [open, setOpen] = useStickyState<boolean>(true, 'compass-market-chart-open');
  const [range, setRange] = useState<RangeKey>('3M');

  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 mb-8 overflow-hidden">
      <div className="px-4 sm:px-6 py-3 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LineChartIcon className="w-4 h-4 text-indigo-500" />
          <h3 className="font-bold text-gray-900">大盤指數</h3>
        </div>
        <button
          onClick={() => setOpen(o => !o)}
          className="flex items-center gap-1 text-xs text-gray-500 hover:text-indigo-600"
          aria-expanded={open}
        >
          {open ? '收合走勢' : '展開走勢'}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 p-3 sm:p-4">
        {MARKET_INDICES.map(idx => {
          const q = marketQuotes[idx.symbol];
          const pts = q ? quoteChangePoints(q) : 0;
          const active = idx.symbol === selected;
          return (
            <button
              key={idx.symbol}
              onClick={() => { setSelected(idx.symbol); setOpen(true); }}
              className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${
                active && open ? 'border-indigo-300 bg-indigo-50/60' : 'border-gray-100 hover:border-gray-200 hover:bg-gray-50'
              }`}
              aria-pressed={active}
            >
              <p className="text-xs text-gray-500">{idx.name}</p>
              {q ? (
                <>
                  <p className="text-lg font-bold text-gray-900 tabular-nums leading-tight mt-0.5">{fmtPts(q.price)}</p>
                  <p className={`text-xs font-medium tabular-nums ${upDown(pts)}`}>
                    {pts > 0 ? '▲' : pts < 0 ? '▼' : ''}{fmtPts(Math.abs(pts))}
                    <span className="ml-1 opacity-80">({signedPct(q.changePercent)})</span>
                  </p>
                </>
              ) : (
                <div className="mt-1 space-y-1.5 animate-pulse">
                  <div className="h-5 w-24 bg-gray-200 rounded" />
                  <div className="h-3 w-16 bg-gray-100 rounded" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {open && (
        <IndexCompareChart
          symbol={selected}
          range={range}
          onRange={setRange}
          stockItems={stockItems}
          usdToTwd={usdToTwd}
        />
      )}
    </div>
  );
}

function IndexCompareChart({ symbol, range, onRange, stockItems, usdToTwd }: {
  symbol: MarketIndexSymbol;
  range: RangeKey;
  onRange: (r: RangeKey) => void;
  stockItems: StockItem[];
  usdToTwd: number;
}) {
  const days = RANGES.find(r => r.key === range)!.days;
  const indexName = MARKET_INDICES.find(i => i.symbol === symbol)!.name;
  const symbols = useMemo(() => [symbol, ...stockItems.map(i => i.symbol)], [symbol, stockItems]);
  const { bars, loading, error } = useHistoryBars(symbols, days);

  const data = useMemo(() => {
    const indexBars = bars.get(symbol) ?? [];
    const indexRet = toReturnSeries(indexBars, b => b.close);
    // 以指數的交易日為主軸;組合報酬用「目前持股套用整段期間」計算,不受中途加碼影響
    const portfolio = stockItems.length
      ? toReturnSeries(buildPortfolioSeries(stockItems, bars, usdToTwd, { respectPurchaseDate: false }), p => p.value)
      : [];
    const pMap = new Map(portfolio.map(p => [p.date, p.pct]));
    const closeMap = new Map(indexBars.map(b => [b.date, b.close]));
    let lastP: number | undefined;
    return indexRet.map(p => {
      if (pMap.has(p.date)) lastP = pMap.get(p.date);
      return { date: p.date, index: p.pct, portfolio: portfolio.length ? lastP : undefined, close: closeMap.get(p.date) };
    });
  }, [bars, symbol, stockItems, usdToTwd]);

  const first = (bars.get(symbol) ?? [])[0];
  const last = data[data.length - 1];
  const indexPct = last?.index ?? 0;
  const portfolioPct = last?.portfolio;
  const ptsDiff = first && last?.close !== undefined ? last.close - first.close : 0;

  return (
    <div className="px-3 sm:px-6 pb-5 border-t border-gray-50 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="text-sm">
          <p className="text-gray-500">
            {indexName} 近{RANGES.find(r => r.key === range)!.label}
            {data.length > 1 && (
              <span className={`ml-2 font-semibold tabular-nums ${upDown(indexPct)}`}>
                {ptsDiff >= 0 ? '+' : '−'}{fmtPts(Math.abs(ptsDiff))} 點（{signedPct(indexPct)}）
              </span>
            )}
          </p>
          {portfolioPct !== undefined && data.length > 1 && (
            <p className="text-gray-500 mt-0.5">
              目前持股組合 <span className={`font-semibold tabular-nums ${upDown(portfolioPct)}`}>{signedPct(portfolioPct)}</span>
              <span className={`ml-2 text-xs px-1.5 py-0.5 rounded ${portfolioPct >= indexPct ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'}`}>
                {portfolioPct >= indexPct ? '贏' : '輸'}大盤 {Math.abs(portfolioPct - indexPct).toFixed(2)} 個百分點
              </span>
            </p>
          )}
        </div>
        <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-medium">
          {RANGES.map(r => (
            <button
              key={r.key}
              onClick={() => onRange(r.key)}
              className={`px-3 py-1.5 transition-colors ${range === r.key ? 'bg-indigo-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-60 flex items-center justify-center text-sm text-gray-400 animate-pulse">載入走勢中...</div>
      ) : error || data.length === 0 ? (
        <div className="h-60 flex items-center justify-center text-sm text-rose-400">無法載入{indexName}走勢</div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`}
              tick={{ fontSize: 11, fill: '#9ca3af' }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: number) => `${v.toFixed(0)}%`}
              tick={{ fontSize: 11, fill: '#9ca3af' }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <ReferenceLine y={0} stroke="#d1d5db" />
            <Tooltip
              formatter={(v, name, item) => {
                const pct = signedPct(Number(v));
                if (name === indexName) {
                  const close = (item?.payload as { close?: number } | undefined)?.close;
                  return [close !== undefined ? `${fmtPts(close)} 點（${pct}）` : pct, name];
                }
                return [pct, name];
              }}
              contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="index" name={indexName} stroke={INDEX_COLOR} strokeWidth={2} dot={false} />
            {stockItems.length > 0 && (
              <Line type="monotone" dataKey="portfolio" name="目前持股組合" stroke={PORTFOLIO_COLOR} strokeWidth={2} dot={false} connectNulls />
            )}
          </LineChart>
        </ResponsiveContainer>
      )}
      <p className="text-[11px] text-gray-400 mt-2">
        報酬率以區間第一個交易日為基準；「目前持股組合」假設整段期間都持有現在的股數（不含股利、不受中途加碼影響），方便與大盤比較。
      </p>
    </div>
  );
}
