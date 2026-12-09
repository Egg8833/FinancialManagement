"use client";

import { useMemo, useState } from 'react';
import { ArrowUpRight, ArrowDownRight, Plus, Minus, ChevronDown } from 'lucide-react';
import type { MarketIndexPoint } from '../../types';
import type { DiffRow } from '../../lib/snapshotDetail';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { marketIndexName, marketPointPct } from '../../lib/marketIndex';


/**
 * 顏色語意(與全站一致):一律採台股慣例「漲紅跌綠」,只看數值方向。
 * Tone 仍保留,標示各區塊性質(資產 / 股票 / 負債、支出)。
 */
export type Tone = 'good-up' | 'stock' | 'bad-up';

export function deltaClass(delta: number, _tone: Tone) {
  if (delta === 0) return 'text-gray-400';
  return delta > 0 ? 'text-rose-600' : 'text-emerald-600';
}

export function useFmt() {
  const mf = useMoneyFormat();
  return useMemo(() => ({
    money: (n: number) => mf.money(n),
    /** 手機窄欄用:以「萬」為單位 */
    compact: (n: number) => mf.wan(n),
    /** 隱藏金額時只留箭頭,不顯示遮罩 */
    signed: (n: number) => (mf.show ? (n === 0 ? '±0' : mf.signed(n)) : ''),
    pct: (delta: number, before: number | null) =>
      before && before !== 0 ? `${delta >= 0 ? '+' : '−'}${Math.abs((delta / before) * 100).toFixed(1)}%` : '',
  }), [mf]);
}

export function SummaryTile({ label, now, before, tone, fmt }: {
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

export function StatusIcon({ row, tone }: { row: DiffRow; tone: Tone }) {
  const cls = `w-3.5 h-3.5 shrink-0 ${deltaClass(row.delta, tone)}`;
  if (row.status === 'new') return <Plus className={cls} aria-label="新增" />;
  if (row.status === 'removed') return <Minus className={cls} aria-label="移除" />;
  if (row.status === 'up') return <ArrowUpRight className={cls} aria-label="增加" />;
  if (row.status === 'down') return <ArrowDownRight className={cls} aria-label="減少" />;
  return <span className="w-3.5 h-3.5 shrink-0" />;
}

export function DiffSection({ title, icon, rows, tone, fmt, hasPrev, note }: {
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

/** 當天大盤指數(收盤價、漲跌點數與幅度) */
export function MarketStrip({ market, estimated }: { market: MarketIndexPoint[]; estimated: boolean }) {
  return (
    <div className="rounded-xl border border-gray-100 px-3 py-2.5">
      <p className="text-xs font-bold text-gray-600 mb-1.5">
        當天大盤
        {estimated && <span className="ml-1.5 font-normal text-gray-400">（依歷史收盤價補上）</span>}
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
  );
}
