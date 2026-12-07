"use client";

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, ChevronLeft, ChevronRight, ArrowUpRight, ArrowDownRight, Plus, Minus,
  Wallet, LineChart, CreditCard, Receipt, ChevronDown, Info,
} from 'lucide-react';
import type { AssetSnapshot } from '../../types';
import { diffCategories, diffLines, mergeStockLines, previousSnapshot, type DiffRow } from '../../lib/snapshotDetail';
import { useSnapshotDetails } from '../../hooks/useSnapshotDetails';
import { useMarketForDate } from '../../hooks/useMarketForDate';
import { marketIndexName, marketPointPct } from '../../lib/marketIndex';

/**
 * 顏色語意(與全站一致):一律採台股慣例「漲紅跌綠」,只看數值方向。
 * Tone 仍保留,標示各區塊性質(資產 / 股票 / 負債、支出)。
 */
type Tone = 'good-up' | 'stock' | 'bad-up';

function deltaClass(delta: number, _tone: Tone) {
  if (delta === 0) return 'text-gray-400';
  return delta > 0 ? 'text-rose-600' : 'text-emerald-600';
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
function dateLabel(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  const wd = WEEKDAYS[new Date(y, m - 1, day).getDay()];
  return `${y}/${m}/${day}(${wd})`;
}

function useFmt(showValues: boolean) {
  return useMemo(() => ({
    money: (n: number) => (showValues ? `NT$ ${Math.round(n).toLocaleString()}` : '****'),
    /** 手機窄欄用:以「萬」為單位 */
    compact: (n: number) => (showValues ? `${(n / 10_000).toLocaleString(undefined, { maximumFractionDigits: 1 })}萬` : '****'),
    signed: (n: number) => (showValues ? `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(Math.round(n)).toLocaleString()}` : ''),
    pct: (delta: number, before: number | null) =>
      before && before !== 0 ? `${delta >= 0 ? '+' : '−'}${Math.abs((delta / before) * 100).toFixed(1)}%` : '',
  }), [showValues]);
}

function SummaryTile({ label, now, before, tone, fmt }: {
  label: string; now: number; before: number | undefined; tone: Tone; fmt: ReturnType<typeof useFmt>;
}) {
  const delta = before === undefined ? null : now - before;
  return (
    <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5 min-w-0">
      <p className="text-[11px] font-semibold text-gray-500">{label}</p>
      <p className="text-base sm:text-lg font-bold text-gray-900 tabular-nums truncate">
        <span className="sm:hidden">{fmt.compact(now)}</span>
        <span className="hidden sm:inline">{fmt.money(now)}</span>
      </p>
      {delta !== null && (
        <p className={`text-xs font-semibold tabular-nums ${deltaClass(delta, tone)}`}>
          {delta === 0 ? '無變化' : <>{delta > 0 ? '▲' : '▼'} {fmt.signed(delta)} <span className="font-normal">{fmt.pct(delta, before ?? null)}</span></>}
        </p>
      )}
    </div>
  );
}

function StatusIcon({ row, tone }: { row: DiffRow; tone: Tone }) {
  const cls = `w-3.5 h-3.5 shrink-0 ${deltaClass(row.delta, tone)}`;
  if (row.status === 'new') return <Plus className={cls} aria-label="新增" />;
  if (row.status === 'removed') return <Minus className={cls} aria-label="移除" />;
  if (row.status === 'up') return <ArrowUpRight className={cls} aria-label="增加" />;
  if (row.status === 'down') return <ArrowDownRight className={cls} aria-label="減少" />;
  return <span className="w-3.5 h-3.5 shrink-0" />;
}

function DiffSection({ title, icon, rows, tone, fmt, hasPrev, note }: {
  title: string; icon: React.ReactNode; rows: DiffRow[]; tone: Tone;
  fmt: ReturnType<typeof useFmt>; hasPrev: boolean; note?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  if (!rows.length) return null;
  const changed = rows.filter(r => r.delta !== 0);
  const unchanged = rows.filter(r => r.delta === 0);
  // 沒有前次資料可比較時全部列出;有比較時預設只列有變動的
  const visible = !hasPrev || showAll ? rows : changed;
  const total = rows.reduce((s, r) => s + r.now, 0);
  const totalDelta = rows.reduce((s, r) => s + r.delta, 0);

  return (
    <section className="rounded-xl border border-gray-100 overflow-hidden">
      <header className="flex items-center gap-2 px-3 py-2 bg-gray-50 border-b border-gray-100">
        {icon}
        <h3 className="text-sm font-bold text-gray-800">{title}</h3>
        {hasPrev && changed.length > 0 && (
          <span className="text-[11px] text-gray-500">{changed.length} 項有變動</span>
        )}
        <span className="ml-auto text-xs text-gray-600 tabular-nums">
          {fmt.money(total)}
          {hasPrev && totalDelta !== 0 && (
            <span className={`ml-1.5 font-semibold ${deltaClass(totalDelta, tone)}`}>{fmt.signed(totalDelta)}</span>
          )}
        </span>
      </header>
      {note && <p className="px-3 py-1.5 text-[11px] text-gray-500 border-b border-gray-100">{note}</p>}
      {visible.length === 0 ? (
        <p className="px-3 py-3 text-xs text-gray-400">與前一筆相比沒有變動</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {visible.map(r => (
            <li key={r.key} className="flex items-center gap-2 px-3 py-2 text-sm">
              {hasPrev && <StatusIcon row={r} tone={tone} />}
              <span className="min-w-0 flex-1 truncate text-gray-800">
                {r.name}
                {r.group && <span className="ml-1.5 text-[11px] text-gray-400">{r.group}</span>}
                {r.status === 'new' && <span className="ml-1.5 text-[10px] font-bold text-indigo-600">新增</span>}
                {r.status === 'removed' && <span className="ml-1.5 text-[10px] font-bold text-gray-400">已移除</span>}
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className={`block text-gray-900 ${r.status === 'removed' ? 'line-through text-gray-400' : ''}`}>
                  {fmt.money(r.status === 'removed' ? (r.before ?? 0) : r.now)}
                </span>
                {hasPrev && r.delta !== 0 && (
                  <span className={`block text-[11px] font-semibold ${deltaClass(r.delta, tone)}`}>
                    {fmt.signed(r.delta)} {r.status === 'up' || r.status === 'down' ? fmt.pct(r.delta, r.before) : ''}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {hasPrev && unchanged.length > 0 && (
        <button
          onClick={() => setShowAll(v => !v)}
          className="w-full flex items-center justify-center gap-1 px-3 py-1.5 text-[11px] text-gray-500 hover:bg-gray-50 border-t border-gray-100"
        >
          <ChevronDown className={`w-3 h-3 transition-transform ${showAll ? 'rotate-180' : ''}`} />
          {showAll ? '只看有變動的項目' : `另有 ${unchanged.length} 項無變動`}
        </button>
      )}
    </section>
  );
}

export function SnapshotDetailDialog({ snapshots, snapshotId, showValues, onNavigate, onClose }: {
  snapshots: AssetSnapshot[];
  snapshotId: string;
  showValues: boolean;
  onNavigate: (id: string) => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const fmt = useFmt(showValues);

  const sorted = useMemo(() => [...snapshots].sort((a, b) => a.date.localeCompare(b.date)), [snapshots]);
  const index = sorted.findIndex(s => s.id === snapshotId);
  const snap = sorted[index];
  const prev = snap ? previousSnapshot(sorted, snap) : undefined;
  const older = index > 0 ? sorted[index - 1] : undefined;
  const newer = index >= 0 && index < sorted.length - 1 ? sorted[index + 1] : undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && older) onNavigate(older.id);
      if (e.key === 'ArrowRight' && newer) onNavigate(newer.id);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [older, newer, onClose, onNavigate]);

  // 雲端模式的快照列表只有摘要,細項於開啟時才載入
  const { details, loading: detailLoading } = useSnapshotDetails([snap, prev]);
  const d = snap ? details.get(snap.id) : undefined;
  const p = prev ? details.get(prev.id) : undefined;
  const hasPrevDetail = !!p;

  const sections = useMemo(() => {
    if (!d) return null;
    return {
      assets: diffLines(d.as, p?.as),
      // 同一檔股票(多個證券戶、多筆買進)合併成一列
      stocks: diffLines(mergeStockLines(d.st), p ? mergeStockLines(p.st) : undefined),
      liabilities: diffLines(d.li, p?.li),
      expenses: diffLines(d.ex, p?.ex),
    };
  }, [d, p]);

  // 變動焦點:資產與個股中變動最大的三項
  const movers = useMemo(() => {
    if (!sections || !hasPrevDetail) return [];
    return [
      ...sections.assets.filter(r => !r.key.startsWith('auto-')).map(r => ({ ...r, tone: 'good-up' as Tone })),
      ...sections.stocks.map(r => ({ ...r, tone: 'stock' as Tone })),
    ]
      .filter(r => r.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 3);
  }, [sections, hasPrevDetail]);

  const categories = useMemo(() => (snap ? diffCategories(snap, prev) : []), [snap, prev]);

  // 大盤:快照有存就用;舊快照以歷史收盤價補上
  const hasStoredMarket = !!snap?.market?.length;
  const fallbackMarket = useMarketForDate(snap?.date, !!snap && !hasStoredMarket);
  const market = hasStoredMarket ? snap!.market! : fallbackMarket;

  if (!mounted || !snap) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${snap.date} 資產明細`}
    >
      <div
        className="bg-white w-full sm:max-w-2xl max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* 標題列 */}
        <div className="flex items-center gap-2 px-4 sm:px-5 py-3 border-b border-gray-100">
          <button
            onClick={() => older && onNavigate(older.id)} disabled={!older}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="前一筆"
          ><ChevronLeft className="w-5 h-5" /></button>
          <div className="min-w-0 flex-1 text-center">
            <p className="font-bold text-gray-900">{dateLabel(snap.date)} 資產明細</p>
            <p className="text-[11px] text-gray-500">
              {prev ? `與 ${dateLabel(prev.date)} 相比` : '這是第一筆紀錄,沒有可比較的前一筆'}
            </p>
          </div>
          <button
            onClick={() => newer && onNavigate(newer.id)} disabled={!newer}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="後一筆"
          ><ChevronRight className="w-5 h-5" /></button>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="關閉">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <SummaryTile label="總資產" now={snap.totalAssets} before={prev?.totalAssets} tone="good-up" fmt={fmt} />
            <SummaryTile label="總負債" now={snap.totalLiabilities} before={prev?.totalLiabilities} tone="bad-up" fmt={fmt} />
            <SummaryTile label="淨資產" now={snap.netWorth} before={prev?.netWorth} tone="good-up" fmt={fmt} />
          </div>

          {market && market.length > 0 && (
            <div className="rounded-xl border border-gray-100 px-3 py-2.5">
              <p className="text-xs font-bold text-gray-600 mb-1.5">
                當天大盤
                {!hasStoredMarket && <span className="ml-1.5 font-normal text-gray-400">（依歷史收盤價補上）</span>}
              </p>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5">
                {market.map(m => (
                  <li key={m.s} className="text-xs min-w-0">
                    <span className="text-gray-500">{marketIndexName(m.s)}</span>
                    <span className="block text-sm font-semibold text-gray-900 tabular-nums">
                      {m.c.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className={`block tabular-nums font-medium ${deltaClass(m.d, 'stock')}`}>
                      {m.d > 0 ? '▲' : m.d < 0 ? '▼' : ''}{Math.abs(m.d).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                      <span className="ml-1 opacity-80">({marketPointPct(m) >= 0 ? '+' : ''}{marketPointPct(m).toFixed(2)}%)</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {movers.length > 0 && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-100 px-3 py-2.5 text-sm">
              <p className="text-xs font-bold text-indigo-700 mb-1">變動最大</p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {movers.map(m => (
                  <li key={m.key} className="text-gray-800">
                    {m.name}
                    <span className={`ml-1 font-semibold tabular-nums ${deltaClass(m.delta, m.tone)}`}>
                      {m.delta > 0 ? '▲' : '▼'}{showValues ? ` ${fmt.signed(m.delta)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {detailLoading && !sections ? (
            <p className="flex items-center gap-1.5 text-xs text-gray-500" role="status">
              <Info className="w-3.5 h-3.5 shrink-0" />
              載入細項中…
            </p>
          ) : sections ? (
            <>
              {prev && !hasPrevDetail && (
                <p className="flex items-start gap-1.5 text-xs text-gray-500">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  前一筆是舊紀錄,沒有細項可以逐項比較;下方顯示這一天的完整明細。
                </p>
              )}
              <DiffSection title="資產明細" icon={<Wallet className="w-4 h-4 text-emerald-500" />} rows={sections.assets} tone="good-up" fmt={fmt} hasPrev={hasPrevDetail} />
              <DiffSection title="個股市值" icon={<LineChart className="w-4 h-4 text-indigo-500" />} rows={sections.stocks} tone="stock" fmt={fmt} hasPrev={hasPrevDetail} note={hasPrevDetail ? '台股慣例:漲紅跌綠' : undefined} />
              <DiffSection title="負債明細" icon={<CreditCard className="w-4 h-4 text-rose-500" />} rows={sections.liabilities} tone="bad-up" fmt={fmt} hasPrev={hasPrevDetail} />
              <DiffSection
                title="本月支出" icon={<Receipt className="w-4 h-4 text-amber-500" />} rows={sections.expenses} tone="bad-up" fmt={fmt} hasPrev={hasPrevDetail}
                note={`當月收入 ${fmt.money(d!.inc)}・支出(含貸款、利息)${fmt.money(d!.exp)}${hasPrevDetail && p!.exp !== d!.exp ? `,支出較前一筆 ${fmt.signed(d!.exp - p!.exp)}` : ''}`}
              />
            </>
          ) : (
            <>
              <p className="flex items-start gap-1.5 text-xs text-gray-500">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                這是較早的紀錄,只保存了分類總額。之後每天的紀錄都會包含每個項目、個股與支出的細項。
              </p>
              {categories.length > 0 && (
                <DiffSection title="資產分類" icon={<Wallet className="w-4 h-4 text-emerald-500" />} rows={categories} tone="good-up" fmt={fmt} hasPrev={!!prev} />
              )}
            </>
          )}
        </div>

        <p className="px-4 sm:px-5 py-2 border-t border-gray-100 text-[11px] text-gray-400 hidden sm:block">
          ← → 切換日期・Esc 關閉
        </p>
      </div>
    </div>,
    document.body,
  );
}
