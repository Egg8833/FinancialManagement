"use client";

import { useState } from 'react';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';
import type { DividendRecord, StockItem, StockQuote } from '../../../types';
import type { NextDividend } from '../../../lib/upcomingDividends';
import type { PerformanceMetrics } from '../../../lib/performanceCalc';
import { isSingleStock, isUSDPosition } from '../../../lib/stockCalc';
import { CONCENTRATION_PCT } from '../../../lib/brokerageSummary';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { perShareText } from '../../../lib/moneyFormat';
import { AddDividendRow } from './AddDividendRow';
import { NextDividendBadge, nextAmountTWD, shortDate } from './UpcomingDividendsCard';

const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${(n * 100).toFixed(2)}%`;
/** 台股慣例:漲紅跌綠 */
const tone = (n: number | null) => (n === null ? 'text-gray-400' : n >= 0 ? 'text-rose-600' : 'text-emerald-600');

function holdingPeriodBadge(days: number | null): { label: string; cls: string } | null {
  if (days === null) return null;
  if (days < 365) return { label: `短期 ${days}天`, cls: 'bg-amber-100 text-amber-700' };
  if (days < 1095) return { label: `中期 ${Math.floor(days / 365)}年`, cls: 'bg-blue-100 text-blue-700' };
  return { label: `長期 ${Math.floor(days / 365)}年`, cls: 'bg-emerald-100 text-emerald-700' };
}

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-gray-400 mb-0.5">{label}</p>
      {children}
    </div>
  );
}

/** 績效分析的一檔股票(已依代號合併各證券戶) */
export function StockPerformanceRow({
  item, quote, metrics, weightPct, records, usdToTwd, next, onAddDividend, onDeleteDividend,
}: {
  item: StockItem;
  quote: StockQuote | undefined;
  metrics: PerformanceMetrics;
  /** 佔組合市值 %;組合無市值時為 null */
  weightPct: number | null;
  /** 這檔的股利紀錄 */
  records: DividendRecord[];
  usdToTwd: number;
  next: NextDividend | null;
  onAddDividend: (record: Omit<DividendRecord, 'id' | 'source'>) => void;
  onDeleteDividend: (id: string) => void;
}) {
  const f = useMoneyFormat();
  const [showDividends, setShowDividends] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const m = metrics;
  const isConcentrated = isSingleStock(item.symbol, quote) && (weightPct ?? 0) >= CONCENTRATION_PCT;
  const badge = holdingPeriodBadge(m.holdingDays);
  const displayName = quote?.shortName ?? item.symbol;
  const currency: 'TWD' | 'USD' = isUSDPosition(item.symbol, quote) ? 'USD' : 'TWD';
  const nextTWD = next ? nextAmountTWD(next, usdToTwd) : null;

  return (
    <div className={`border rounded-xl overflow-hidden ${isConcentrated ? 'border-amber-300' : 'border-gray-100'}`}>
      <div className="p-4 bg-white">
        {/* 名稱列 */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-bold text-sm text-gray-900 truncate">{displayName}</p>
              {badge && <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>}
              {isConcentrated && (
                <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700">
                  <AlertTriangle className="w-2.5 h-2.5" /> 集中 {weightPct!.toFixed(0)}%
                </span>
              )}
            </div>
            <p className="text-xs text-gray-400 truncate">{item.symbol}</p>
          </div>
          <button
            onClick={() => setShowDividends(v => !v)}
            className="shrink-0 text-xs text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
            aria-expanded={showDividends}
          >
            股利 ({records.length}) {showDividends ? '▲' : '▼'}
          </button>
        </div>

        {/* 指標:手機 2 欄、平板 3 欄、桌機 6 欄 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3 mt-3 tabular-nums">
          <Metric label="投入成本">
            <p className="font-medium text-sm">{m.costTWD > 0 ? f.num(m.costTWD) : '—'}</p>
          </Metric>
          <Metric label="佔比">
            <p className={`font-bold text-sm ${isConcentrated ? 'text-amber-600' : 'text-gray-600'}`}>
              {weightPct !== null ? `${weightPct.toFixed(1)}%` : '—'}
            </p>
          </Metric>
          <Metric label="未實現損益">
            <p className={`font-bold text-sm ${tone(m.unrealizedPct)}`}>
              {m.unrealizedPct !== null ? fmtPct(m.unrealizedPct) : '—'}
            </p>
          </Metric>
          <Metric label="已收股利">
            <p className="font-medium text-sm text-emerald-600">{m.dividendsTWD > 0 ? f.num(m.dividendsTWD) : '—'}</p>
          </Metric>
          <Metric label="下次配息">
            {next ? (
              <>
                <p className="font-medium text-sm text-emerald-600">{nextTWD !== null ? f.num(nextTWD) : '金額未公告'}</p>
                <p className="text-[10px] text-gray-400 flex items-center gap-1 flex-wrap">
                  {shortDate(next.exDate)} 除息 <NextDividendBadge status={next.status} />
                </p>
              </>
            ) : (
              <p className="font-medium text-sm text-gray-300">—</p>
            )}
          </Metric>
          <Metric label="年化報酬率">
            <p className={`font-bold text-sm ${tone(m.annualized)}`}>
              {m.annualized !== null ? fmtPct(m.annualized) : (item.purchaseDate ? '—' : '未設購買日')}
            </p>
          </Metric>
        </div>

        {/* 含息總報酬 */}
        <div className="mt-3 pt-2 border-t border-gray-50 flex items-center gap-2">
          <span className="text-xs text-gray-400">含息總報酬：</span>
          <span className={`text-sm font-bold ${tone(m.totalReturnPct)}`}>
            {m.totalReturnPct !== null ? fmtPct(m.totalReturnPct) : '—'}
          </span>
        </div>
      </div>

      {/* 股利展開區 */}
      {showDividends && (
        <div className="border-t border-gray-100 bg-gray-50 p-3 space-y-2">
          {records.length === 0 && !isAdding && (
            <p className="text-xs text-gray-400 text-center py-2">尚無股利記錄</p>
          )}
          {records.map(r => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs bg-white rounded-lg px-3 py-2">
              <span className="text-gray-500 tabular-nums">{r.date}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${r.type === 'stock' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-600'}`}>
                {r.type === 'stock' ? '股票股利' : '現金股利'}
              </span>
              <span className="tabular-nums">每股 {perShareText(r.dividendPerShare)} · {f.qty(r.shares)} 股</span>
              <span className="font-medium text-emerald-600 tabular-nums">
                {r.type === 'stock' ? `配 ${f.qty(r.dividendPerShare * r.shares)} 股` : `${f.num(r.dividendPerShare * r.shares)} ${r.currency}`}
              </span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${r.source === 'auto' ? 'bg-indigo-100 text-indigo-600' : 'bg-gray-100 text-gray-500'}`}>
                {r.source === 'auto' ? 'Auto' : '手動'}
              </span>
              <button onClick={() => onDeleteDividend(r.id)} className="text-gray-300 hover:text-rose-500" aria-label="刪除股利紀錄">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {isAdding && (
            <AddDividendRow
              symbol={item.symbol} currentShares={item.shares} currency={currency}
              onConfirm={record => { onAddDividend(record); setIsAdding(false); }}
              onCancel={() => setIsAdding(false)}
            />
          )}
          <button
            onClick={() => setIsAdding(true)}
            className="w-full text-xs text-indigo-600 hover:text-indigo-800 flex items-center justify-center gap-1 py-1"
          >
            <Plus className="w-3 h-3" /> 手動新增股利
          </button>
        </div>
      )}
    </div>
  );
}
