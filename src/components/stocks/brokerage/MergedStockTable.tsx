"use client";
import { AlertTriangle } from 'lucide-react';
import { MARKET_BADGE, LOT_SIZE, type Market } from '../../../lib/stockUtils';
import { formatQty } from '../../../lib/stockCalc';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { MASK } from '../../../lib/moneyFormat';
import {
  CONCENTRATION_PCT, concentratedStocks, pct, shortSymbol, weightOf as weightOfTotal, type BrokerageSummaryData,
} from '../../../lib/brokerageSummary';

const signedPct = (p: number, digits = 2) => `${p >= 0 ? '+' : ''}${p.toFixed(digits)}%`;
/** 台灣慣例:漲紅跌綠 */
const tone = (n: number) => (n >= 0 ? 'text-rose-600' : 'text-emerald-600');

/** 證券戶總覽「依股票合併」檢視:集中風險提示 + 合併持股表 */
export function MergedStockTable({ data }: { data: BrokerageSummaryData }) {
  const f = useMoneyFormat();
  const fmt = f.num;
  const signed = f.signed;
  const qty = (n: number, m: Market) => (f.show ? formatQty(n, m) : MASK);
  const { stocks, totals } = data;
  const totalCost = totals.cost;
  const totalValue = totals.value;
  const totalDividend = totals.dividend;
  const totalProfit = totals.profit;
  const twShares = totals.twShares;
  const weightOf = (v: number) => weightOfTotal(v, totalValue);
  const concentrated = concentratedStocks(data);

  return (
    <>
      {concentrated.length > 0 && (
        <div className="mx-4 sm:mx-6 mt-4 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-700">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            {concentrated.map(s => `${shortSymbol(s.symbol)}${s.name ? ` ${s.name}` : ''}（${weightOf(s.valueTWD).toFixed(1)}%）`).join('、')}
            {' '}單一個股超過總市值 {CONCENTRATION_PCT}%，留意集中風險。
          </span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm [&_td:first-child]:whitespace-nowrap [&_th]:whitespace-nowrap min-w-240">
          <thead>
            <tr className="text-xs text-gray-400 border-b border-gray-100">
              <th className="text-left font-medium px-6 py-3">標的</th>
              <th className="text-right font-medium px-3 py-3">合計持有</th>
              <th className="text-left font-medium px-3 py-3">分布證券戶</th>
              <th className="text-right font-medium px-3 py-3">均價</th>
              <th className="text-right font-medium px-3 py-3">成本</th>
              <th className="text-right font-medium px-3 py-3">市值</th>
              <th className="text-right font-medium px-3 py-3">損益</th>
              <th className="text-right font-medium px-3 py-3">股利 / 含息</th>
              <th className="text-right font-medium px-6 py-3">報酬率 / 占比</th>
            </tr>
          </thead>
          <tbody>
            {stocks.map(s => {
              const profit = s.valueTWD - s.costTWD;
              const weight = weightOf(s.valueTWD);
              const avg = s.shares > 0 ? s.nativeCost / s.shares : 0;
              const isConcentrated = s.isSingle && weight >= CONCENTRATION_PCT;
              return (
                <tr key={s.symbol} className="border-b border-gray-50 align-top hover:bg-slate-50">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[9px] px-1 rounded font-semibold ${MARKET_BADGE[s.market]}`}>{s.market}</span>
                      <span className="font-semibold text-gray-900">{shortSymbol(s.symbol)}</span>
                    </div>
                    {s.name && <p className="text-xs text-gray-400 mt-0.5">{s.name}</p>}
                  </td>
                  <td className="px-3 py-4 text-right">
                    <p className="font-semibold text-gray-900 tabular-nums">{qty(s.shares, s.market)}</p>
                    {s.market === '台股' && (
                      <p className="text-xs text-gray-400 mt-0.5 tabular-nums">{f.qty(s.shares)} 股</p>
                    )}
                  </td>
                  <td className="px-3 py-4">
                    <div className="flex flex-wrap gap-1">
                      {s.platforms.map(p => (
                        <span key={p.platform} className="text-xs px-1.5 py-0.5 rounded bg-gray-50 border border-gray-100 text-gray-600">
                          {p.platform} <span className="text-gray-400 tabular-nums">{qty(p.shares, s.market)}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-4 text-right tabular-nums text-gray-700">
                    {s.currencySymbol}{avg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-4 text-right tabular-nums text-gray-700">{fmt(s.costTWD)}</td>
                  <td className="px-3 py-4 text-right tabular-nums font-semibold text-gray-900">{fmt(s.valueTWD)}</td>
                  <td className={`px-3 py-4 text-right tabular-nums font-semibold ${tone(profit)}`}>{signed(profit)}</td>
                  <td className="px-3 py-4 text-right tabular-nums">
                    <p className="text-rose-600">{s.dividendTWD > 0 ? fmt(s.dividendTWD) : '—'}</p>
                    {s.dividendTWD > 0 && (
                      <p className={`text-xs mt-0.5 ${tone(profit + s.dividendTWD)}`}>{signedPct(pct(profit + s.dividendTWD, s.costTWD))}</p>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right tabular-nums">
                    <p className={`font-medium ${tone(profit)}`}>{signedPct(pct(profit, s.costTWD))}</p>
                    <p className={`text-xs mt-0.5 ${isConcentrated ? 'text-amber-600 font-semibold' : 'text-gray-400'}`}>
                      {isConcentrated && <AlertTriangle className="w-3 h-3 inline mr-0.5 -mt-0.5" />}
                      {weight.toFixed(1)}%
                    </p>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-indigo-50/60 font-semibold">
              <td className="px-6 py-4 text-gray-900">合計 {stocks.length} 檔</td>
              <td className="px-3 py-4 text-right text-xs text-gray-600 font-normal tabular-nums">
                {twShares > 0 && <>台股共 {f.show ? (twShares / LOT_SIZE).toLocaleString(undefined, { maximumFractionDigits: 3 }) : MASK} 張</>}
              </td>
              <td className="px-3 py-4" />
              <td className="px-3 py-4" />
              <td className="px-3 py-4 text-right tabular-nums text-gray-800">{fmt(totalCost)}</td>
              <td className="px-3 py-4 text-right tabular-nums text-gray-900">{fmt(totalValue)}</td>
              <td className={`px-3 py-4 text-right tabular-nums ${tone(totalProfit)}`}>{signed(totalProfit)}</td>
              <td className="px-3 py-4 text-right tabular-nums">
                <p className="text-rose-600">{totalDividend > 0 ? fmt(totalDividend) : '—'}</p>
                {totalDividend > 0 && (
                  <p className={`text-xs mt-0.5 ${tone(totalProfit + totalDividend)}`}>{signedPct(pct(totalProfit + totalDividend, totalCost))}</p>
                )}
              </td>
              <td className={`px-6 py-4 text-right tabular-nums ${tone(totalProfit)}`}>{signedPct(pct(totalProfit, totalCost))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
