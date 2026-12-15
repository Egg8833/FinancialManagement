"use client";

import type { NextDividend } from '../../../lib/upcomingDividends';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { perShareText } from '../../../lib/moneyFormat';

export const shortDate = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 下次配息金額(TWD);每股配息未知回 null */
export function nextAmountTWD(n: NextDividend, usdToTwd: number): number | null {
  return n.amount === null ? null : n.amount * (n.currency === 'USD' ? usdToTwd : 1);
}

export function NextDividendBadge({ status }: { status: NextDividend['status'] }) {
  return status === 'announced'
    ? <span className="px-1 py-px rounded text-[9px] font-bold bg-indigo-100 text-indigo-600">已公告</span>
    : <span className="px-1 py-px rounded text-[9px] font-bold bg-gray-100 text-gray-500">預估</span>;
}

/** 績效分頁上方「接下來的配息」清單 */
export function UpcomingDividendsCard({ list, names, usdToTwd }: {
  list: NextDividend[]; names: Record<string, string>; usdToTwd: number;
}) {
  const f = useMoneyFormat();
  if (list.length === 0) return null;
  const known = list.map(n => nextAmountTWD(n, usdToTwd)).filter((v): v is number => v !== null);
  const total = known.reduce((s, v) => s + v, 0);
  return (
    <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
      <div className="flex items-baseline justify-between gap-2 mb-2 flex-wrap">
        <p className="text-sm font-bold text-gray-900">接下來的配息</p>
        <p className="text-xs text-gray-400">
          合計約 <span className="font-bold text-emerald-600">NT${f.num(total)}</span>
          {known.length < list.length && <span>（{list.length - known.length} 檔金額未知）</span>}
        </p>
      </div>
      <div className="divide-y divide-gray-50">
        {list.map(n => {
          const twd = nextAmountTWD(n, usdToTwd);
          return (
            <div key={n.symbol} className="flex items-center gap-3 py-2 text-xs">
              <span className="w-12 font-bold tabular-nums text-gray-700">{shortDate(n.exDate)}</span>
              <span className="flex-1 min-w-0 truncate text-gray-800">
                {names[n.symbol] ?? n.symbol} <span className="text-gray-400">{n.symbol}</span>
              </span>
              <NextDividendBadge status={n.status} />
              <span className="hidden sm:inline w-36 text-right text-gray-500 tabular-nums">
                {n.dividendPerShare !== null ? `每股 ${perShareText(n.dividendPerShare)} × ${f.qty(n.shares)}` : '每股金額未公告'}
              </span>
              <span className="w-24 text-right font-bold tabular-nums text-emerald-600">{twd !== null ? `NT$${f.num(twd)}` : '—'}</span>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-gray-400 mt-2">
        日期為除息日（台股通常約一個月後入帳）。已公告：台股取自證交所／櫃買中心除權息預告，美股取自 Yahoo；預估：依去年同期除息日推算，金額以每股配息 × 目前股數估算。
      </p>
    </div>
  );
}
