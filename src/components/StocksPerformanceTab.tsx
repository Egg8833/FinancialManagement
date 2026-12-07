'use client';

import { useState, useMemo } from 'react';
import { RefreshCw, ArrowUpDown, AlertTriangle, Info } from 'lucide-react';
import { useSettingsContext } from '../context/SettingsContext';
import { useStockContext } from '../context/StockContext';
import type { DividendRecord } from '../types';
import { useToast } from '../context/ToastContext';
import { localDateStr } from '../lib/dateUtils';
import { cashDividendsBySymbolTWD, isUSDPosition } from '../lib/stockCalc';
import { mergeBySymbol, nhiSummary, performanceMetrics, NHI_RATE, NHI_THRESHOLD } from '../lib/performanceCalc';
import { nextDividendFor, mergeDividendHistory, type NextDividend } from '../lib/upcomingDividends';
import { useUpcomingDividends } from '../hooks/useUpcomingDividends';
import { useDividendSync } from '../hooks/useDividendSync';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { UpcomingDividendsCard } from './stocks/performance/UpcomingDividendsCard';
import { DividendTaxCard } from './stocks/performance/DividendTaxCard';
import { StockPerformanceRow, CONCENTRATION_PCT } from './stocks/performance/StockPerformanceRow';

type SortKey = 'default' | 'return_desc' | 'return_asc' | 'value_desc' | 'holding_desc';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'default', label: '預設' },
  { key: 'return_desc', label: '年化報酬 ↓' },
  { key: 'return_asc', label: '年化報酬 ↑' },
  { key: 'value_desc', label: '市值 ↓' },
  { key: 'holding_desc', label: '持有最久' },
];

const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${(n * 100).toFixed(2)}%`;
const tone = (n: number) => (n >= 0 ? 'text-rose-600' : 'text-emerald-600');

/** 股票頁「績效」分頁:依代號合併後的成本、報酬、股利與下次配息 */
export function StocksPerformanceTab() {
  const { usdToTwd } = useSettingsContext();
  const { stockItems, stockQuotes, dividendRecords, setDividendRecords } = useStockContext();
  const { toast } = useToast();
  const f = useMoneyFormat();
  const { sync, isSyncing } = useDividendSync();
  const [sortKey, setSortKey] = useState<SortKey>('default');

  const handleAddDividend = (record: Omit<DividendRecord, 'id' | 'source'>) => {
    setDividendRecords(prev => [...prev, { ...record, id: `manual-${crypto.randomUUID()}`, source: 'manual' }]);
    toast('已新增股利記錄');
  };
  const handleDeleteDividend = (id: string) => {
    setDividendRecords(prev => prev.filter(r => r.id !== id));
    toast('已刪除股利記錄', 'info');
  };

  // 依代號合併(不分證券戶)後的每檔指標
  const rows = useMemo(() => {
    const divBySymbol = cashDividendsBySymbolTWD(dividendRecords, usdToTwd);
    const now = Date.now();
    return mergeBySymbol(stockItems).map(item => ({
      item,
      metrics: performanceMetrics(item, stockQuotes[item.symbol], usdToTwd, divBySymbol.get(item.symbol) ?? 0, now),
    }));
  }, [stockItems, stockQuotes, dividendRecords, usdToTwd]);

  // 摘要:報酬率只計有報價的部位;已收股利含已賣出部位
  const summary = useMemo(() => {
    let cost = 0, costQuoted = 0, value = 0;
    for (const { metrics: m } of rows) {
      cost += m.costTWD;
      if (m.hasQuote) { costQuoted += m.costTWD; value += m.valueTWD; }
    }
    const dividends = [...cashDividendsBySymbolTWD(dividendRecords, usdToTwd).values()].reduce((s, v) => s + v, 0);
    const unrealized = value - costQuoted;
    return {
      cost, value, dividends,
      unrealizedPct: costQuoted > 0 ? unrealized / costQuoted : 0,
      totalReturnPct: costQuoted > 0 ? (unrealized + dividends) / costQuoted : 0,
    };
  }, [rows, dividendRecords, usdToTwd]);

  const weightOf = (valueTWD: number) => (summary.value > 0 ? (valueTWD / summary.value) * 100 : null);

  const currentYear = Number(localDateStr().slice(0, 4));
  const nhi = useMemo(() => nhiSummary(dividendRecords, currentYear), [dividendRecords, currentYear]);

  // 下次配息:已公告(台股證交所/櫃買、美股 Yahoo)或依市場除息資料推估
  const upcomingData = useUpcomingDividends(stockItems.map(s => s.symbol));
  const { nextBySymbol, upcomingList } = useMemo(() => {
    const today = localDateStr();
    const map = new Map<string, NextDividend>();
    for (const { item } of rows) {
      const currency: 'TWD' | 'USD' = isUSDPosition(item.symbol, stockQuotes[item.symbol]) ? 'USD' : 'TWD';
      const history = mergeDividendHistory(item.symbol, upcomingData.history[item.symbol], dividendRecords);
      const n = nextDividendFor(item.symbol, item.shares, currency, history, upcomingData.announced[item.symbol], today);
      if (n) map.set(item.symbol, n);
    }
    return { nextBySymbol: map, upcomingList: [...map.values()].sort((a, b) => a.exDate.localeCompare(b.exDate)) };
  }, [rows, stockQuotes, dividendRecords, upcomingData]);

  const symbolNames = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [s, q] of Object.entries(stockQuotes)) if (q?.shortName) out[s] = q.shortName;
    return out;
  }, [stockQuotes]);

  const recordsBySymbol = useMemo(() => {
    const map = new Map<string, DividendRecord[]>();
    for (const r of dividendRecords) map.set(r.symbol, [...(map.get(r.symbol) ?? []), r]);
    return map;
  }, [dividendRecords]);

  const concentrated = rows
    .map(({ item, metrics }) => ({ name: stockQuotes[item.symbol]?.shortName ?? item.symbol, weight: weightOf(metrics.valueTWD) ?? 0 }))
    .filter(s => s.weight >= CONCENTRATION_PCT);

  const sortedRows = useMemo(() => {
    const list = [...rows];
    switch (sortKey) {
      case 'return_desc': return list.sort((a, b) => (b.metrics.annualized ?? -Infinity) - (a.metrics.annualized ?? -Infinity));
      case 'return_asc': return list.sort((a, b) => (a.metrics.annualized ?? Infinity) - (b.metrics.annualized ?? Infinity));
      case 'value_desc': return list.sort((a, b) => b.metrics.valueTWD - a.metrics.valueTWD);
      case 'holding_desc': return list.sort((a, b) => (b.metrics.holdingDays ?? 0) - (a.metrics.holdingDays ?? 0));
      default: return list;
    }
  }, [rows, sortKey]);

  return (
    <div className="space-y-6">
      {/* 摘要列 */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: '總投入成本', value: f.num(summary.cost), color: 'text-gray-900' },
          { label: '目前市值', value: f.num(summary.value), color: 'text-gray-900' },
          { label: '未實現損益', value: fmtPct(summary.unrealizedPct), color: tone(summary.unrealizedPct) },
          { label: '已收股利', value: f.num(summary.dividends), color: 'text-emerald-600' },
          { label: '含息總報酬率', value: fmtPct(summary.totalReturnPct), color: tone(summary.totalReturnPct) },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-gray-400 mb-1">{label}</p>
            <p className={`text-lg font-bold tabular-nums ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* 集中度風險提示 */}
      {concentrated.length > 0 && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold text-amber-800">持倉集中度警示</p>
            <p className="text-xs text-amber-700 mt-0.5">
              {concentrated.map(s => `${s.name} (${s.weight.toFixed(0)}%)`).join('、')} 超過組合 {CONCENTRATION_PCT}%，建議適度分散風險。
            </p>
          </div>
        </div>
      )}

      {/* 補充保費警示 */}
      {nhi.count > 0 && (
        <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">
          <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-blue-800">二代健保補充保費提醒（{currentYear} 年）</p>
            <p className="text-xs text-blue-700 mt-0.5">
              本年度共 {nhi.count} 筆台股股利超過 NT${NHI_THRESHOLD.toLocaleString('en-US')}，
              預估須繳補充保費 <span className="font-bold">NT${f.num(nhi.premium)}</span>（費率 {(NHI_RATE * 100).toFixed(2)}%）。
              年度總股利：NT${f.num(nhi.totalTWD)}
            </p>
          </div>
        </div>
      )}

      <DividendTaxCard records={dividendRecords} currentYear={currentYear} month={Number(localDateStr().slice(5, 7))} />

      <UpcomingDividendsCard list={upcomingList} names={symbolNames} usdToTwd={usdToTwd} />

      {/* 工具列：排序 + 同步 */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-xs text-gray-500">排序：</span>
          {SORT_OPTIONS.map(opt => (
            <button
              key={opt.key}
              onClick={() => setSortKey(opt.key)}
              className={`px-2.5 py-1 rounded-lg text-xs transition-colors ${sortKey === opt.key ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-indigo-300'}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => sync()}
          disabled={isSyncing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? '同步中…' : '重新同步股利'}
        </button>
      </div>

      {/* 每股明細 */}
      <div className="space-y-3">
        {stockItems.length === 0 && (
          <p className="text-center text-gray-400 py-8">尚無持倉，請至「持倉」Tab 新增股票</p>
        )}
        {sortedRows.map(({ item, metrics }) => (
          <StockPerformanceRow
            key={item.id}
            item={item}
            quote={stockQuotes[item.symbol]}
            metrics={metrics}
            weightPct={metrics.hasQuote ? weightOf(metrics.valueTWD) : null}
            records={recordsBySymbol.get(item.symbol) ?? []}
            usdToTwd={usdToTwd}
            next={nextBySymbol.get(item.symbol) ?? null}
            onAddDividend={handleAddDividend}
            onDeleteDividend={handleDeleteDividend}
          />
        ))}
      </div>

      {stockItems.some(s => !s.purchaseDate && !s.trades?.length) && (
        <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-4 py-3">
          ⚠️ 部分股票未設定「購買日期」，年化報酬率與自動股利同步需要此資訊。請至「持倉」Tab 編輯。
        </p>
      )}
    </div>
  );
}
