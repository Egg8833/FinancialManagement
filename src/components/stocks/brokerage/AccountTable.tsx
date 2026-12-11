"use client";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { getMarket, MARKET_BADGE, type Market } from '../../../lib/stockUtils';
import { formatQty } from '../../../lib/stockCalc';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { MASK } from '../../../lib/moneyFormat';
import { pct, shortSymbol, weightOf as weightOfTotal, type BrokerageSummaryData } from '../../../lib/brokerageSummary';

const PIE_COLORS = ['#6366f1', '#10b981', '#3b82f6', '#8b5cf6', '#f97316', '#f43f5e', '#14b8a6', '#f59e0b'];
const signedPct = (p: number, digits = 2) => `${p >= 0 ? '+' : ''}${p.toFixed(digits)}%`;
/** 台灣慣例:漲紅跌綠 */
const tone = (n: number) => (n >= 0 ? 'text-rose-600' : 'text-emerald-600');

/** 證券戶總覽「依證券戶」檢視:市值分布圓餅圖 + 各證券戶彙總表 */
export function AccountTable({ data }: { data: BrokerageSummaryData }) {
  const f = useMoneyFormat();
  const fmt = f.num;
  const signed = f.signed;
  const qty = (n: number, m: Market) => (f.show ? formatQty(n, m) : MASK);
  const { stocks, totals } = data;
  const totalCost = totals.cost;
  const totalValue = totals.value;
  const totalDividend = totals.dividend;
  const totalProfit = totals.profit;
  const weightOf = (v: number) => weightOfTotal(v, totalValue);
  const rows = data.accounts;
  const pieData = rows.filter(r => r.valueTWD > 0).map(r => ({ name: r.platform, value: r.valueTWD }));

  return (
    <>
      {pieData.length > 1 && (
        <div className="px-4 sm:px-6 pt-4 flex flex-col sm:flex-row items-center gap-4">
          <div className="shrink-0">
            <ResponsiveContainer width={140} height={140}>
              <PieChart>
                <Pie data={pieData} dataKey="value" innerRadius={40} outerRadius={65} paddingAngle={2}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip
                  formatter={(v) => [`NT$ ${fmt(Number(v))}`, '']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {pieData.map((d, i) => (
              <span key={d.name} className="flex items-center gap-1.5 text-gray-600">
                <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                {d.name}
                <span className="font-semibold text-gray-800 tabular-nums">{weightOf(d.value).toFixed(1)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm [&_td:first-child]:whitespace-nowrap [&_th]:whitespace-nowrap min-w-180">
          <thead>
            <tr className="text-xs text-gray-400 border-b border-gray-100">
              <th className="text-left font-medium px-4 sm:px-6 py-3">證券戶</th>
              <th className="text-left font-medium px-3 py-3">持有標的</th>
              <th className="text-right font-medium px-3 py-3">成本</th>
              <th className="text-right font-medium px-3 py-3">市值</th>
              <th className="text-right font-medium px-3 py-3">損益</th>
              <th className="text-right font-medium px-3 py-3">股利</th>
              <th className="text-right font-medium px-6 py-3">報酬率 / 占比</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const profit = r.valueTWD - r.costTWD;
              return (
                <tr key={r.platform} className="border-b border-gray-50 align-top hover:bg-slate-50">
                  <td className="px-4 sm:px-6 py-4">
                    <p className="font-semibold text-gray-900">{r.platform}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{r.holdings.length} 檔</p>
                  </td>
                  <td className="px-3 py-4">
                    <div className="flex flex-wrap gap-1.5">
                      {r.holdings.map(h => {
                        const hp = h.valueTWD - h.costTWD;
                        const market = getMarket(h.symbol);
                        return (
                          <span
                            key={h.symbol}
                            title={`${qty(h.shares, market)} · 成本 ${fmt(h.costTWD)} · 市值 ${fmt(h.valueTWD)} · 損益 ${signed(hp)}`}
                            className="inline-flex items-center gap-1 whitespace-nowrap text-xs px-2 py-1 rounded-md bg-gray-50 border border-gray-100"
                          >
                            <span className={`text-[9px] px-1 rounded font-semibold ${MARKET_BADGE[market]}`}>{market}</span>
                            <span className="font-semibold text-gray-800">{shortSymbol(h.symbol)}</span>
                            {h.name && <span className="text-gray-400">{h.name}</span>}
                            <span className={`tabular-nums ${tone(hp)}`}>{signedPct(pct(hp, h.costTWD), 1)}</span>
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-4 text-right tabular-nums text-gray-700">{fmt(r.costTWD)}</td>
                  <td className="px-3 py-4 text-right tabular-nums font-semibold text-gray-900">{fmt(r.valueTWD)}</td>
                  <td className={`px-3 py-4 text-right tabular-nums font-semibold ${tone(profit)}`}>{signed(profit)}</td>
                  <td className="px-3 py-4 text-right tabular-nums text-rose-600">{r.dividendTWD > 0 ? fmt(r.dividendTWD) : '—'}</td>
                  <td className="px-6 py-4 text-right tabular-nums">
                    <p className={`font-medium ${tone(profit)}`}>{signedPct(pct(profit, r.costTWD))}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{weightOf(r.valueTWD).toFixed(1)}%</p>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-indigo-50/60 font-semibold">
              <td className="px-4 sm:px-6 py-4 text-gray-900">合計</td>
              <td className="px-3 py-4 text-xs text-gray-500 font-normal">
                {rows.length} 個證券戶 · {stocks.length} 檔標的
              </td>
              <td className="px-3 py-4 text-right tabular-nums text-gray-800">{fmt(totalCost)}</td>
              <td className="px-3 py-4 text-right tabular-nums text-gray-900">{fmt(totalValue)}</td>
              <td className={`px-3 py-4 text-right tabular-nums ${tone(totalProfit)}`}>{signed(totalProfit)}</td>
              <td className="px-3 py-4 text-right tabular-nums text-rose-600">{totalDividend > 0 ? fmt(totalDividend) : '—'}</td>
              <td className={`px-6 py-4 text-right tabular-nums ${tone(totalProfit)}`}>{signedPct(pct(totalProfit, totalCost))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
