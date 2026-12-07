"use client";
import { useState } from 'react';
import { Wallet, Download, AlertTriangle } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { StockItem, StockQuote } from '../../types';
import { getMarket, MARKET_BADGE, LOT_SIZE, type Market } from '../../lib/stockUtils';
import { positionTWD, formatQty, downloadCSV } from '../../lib/stockCalc';
import { localDateStr } from '../../lib/dateUtils';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { MASK } from '../../lib/moneyFormat';
import { platformOf } from '../../lib/stockPortfolio';

/** 單檔占總市值超過此比例時標示集中風險（與「績效與配置」分頁一致） */
const CONCENTRATION_PCT = 30;
const PIE_COLORS = ['#6366f1', '#10b981', '#3b82f6', '#8b5cf6', '#f97316', '#f43f5e', '#14b8a6', '#f59e0b'];

type Holding = {
  symbol: string;
  name: string;
  shares: number;
  costTWD: number;
  valueTWD: number;
  dividendTWD: number;
};

type AccountSummary = {
  platform: string;
  holdings: Holding[];
  costTWD: number;
  valueTWD: number;
  dividendTWD: number;
};

type MergedStock = {
  symbol: string;
  name: string;
  market: Market;
  shares: number;
  nativeCost: number;
  currencySymbol: string;
  costTWD: number;
  valueTWD: number;
  dividendTWD: number;
  platforms: { platform: string; shares: number }[];
};

const pct = (profit: number, cost: number) => (cost > 0 ? (profit / cost) * 100 : 0);
const signedPct = (p: number, digits = 2) => `${p >= 0 ? '+' : ''}${p.toFixed(digits)}%`;
const tone = (n: number) => (n >= 0 ? 'text-rose-600' : 'text-emerald-600');
const shortSymbol = (s: string) => (s.endsWith('.TW') ? s.slice(0, -3) : s);

export function BrokerageSummary({
  stockItems,
  stockQuotes,
  usdToTwd,
  dividendByItem,
}: {
  stockItems: StockItem[];
  stockQuotes: Record<string, StockQuote>;
  usdToTwd: number;
  /** 各持倉分攤到的已收現金股利（TWD），key 為 StockItem.id */
  dividendByItem: Map<string, number>;
}) {
  const f = useMoneyFormat();
  const fmt = f.num;
  const signed = f.signed;
  const qty = (n: number, m: Market) => (f.show ? formatQty(n, m) : MASK);
  const [view, setView] = useState<'account' | 'stock'>('account');
  if (stockItems.length === 0) return null;

  const accounts = new Map<string, AccountSummary>();
  const merged = new Map<string, MergedStock>();

  for (const item of stockItems) {
    const platform = platformOf(item);
    const quote = stockQuotes[item.symbol];
    const { costTWD, valueTWD, rate } = positionTWD(item, quote, usdToTwd);
    const dividendTWD = dividendByItem.get(item.id) ?? 0;

    // 跨證券戶依代號合併
    if (!merged.has(item.symbol)) {
      merged.set(item.symbol, {
        symbol: item.symbol,
        name: quote?.shortName || '',
        market: getMarket(item.symbol),
        shares: 0,
        nativeCost: 0,
        currencySymbol: rate === 1 ? 'NT$' : '$',
        costTWD: 0,
        valueTWD: 0,
        dividendTWD: 0,
        platforms: [],
      });
    }
    const m = merged.get(item.symbol)!;
    m.shares += item.shares;
    m.nativeCost += item.avgCost;
    m.costTWD += costTWD;
    m.valueTWD += valueTWD;
    m.dividendTWD += dividendTWD;
    const mp = m.platforms.find(p => p.platform === platform);
    if (mp) mp.shares += item.shares;
    else m.platforms.push({ platform, shares: item.shares });

    if (!accounts.has(platform)) accounts.set(platform, { platform, holdings: [], costTWD: 0, valueTWD: 0, dividendTWD: 0 });
    const acc = accounts.get(platform)!;
    acc.costTWD += costTWD;
    acc.valueTWD += valueTWD;
    acc.dividendTWD += dividendTWD;

    // 同一證券戶內同代號合併
    const existing = acc.holdings.find(h => h.symbol === item.symbol);
    if (existing) {
      existing.shares += item.shares;
      existing.costTWD += costTWD;
      existing.valueTWD += valueTWD;
      existing.dividendTWD += dividendTWD;
    } else {
      acc.holdings.push({ symbol: item.symbol, name: quote?.shortName || '', shares: item.shares, costTWD, valueTWD, dividendTWD });
    }
  }

  const rows = Array.from(accounts.values()).sort((a, b) => b.valueTWD - a.valueTWD);
  for (const r of rows) r.holdings.sort((a, b) => b.valueTWD - a.valueTWD);
  const stocks = Array.from(merged.values()).sort((a, b) => b.valueTWD - a.valueTWD);

  const totalCost = rows.reduce((s, r) => s + r.costTWD, 0);
  const totalValue = rows.reduce((s, r) => s + r.valueTWD, 0);
  const totalDividend = rows.reduce((s, r) => s + r.dividendTWD, 0);
  const totalProfit = totalValue - totalCost;
  const twShares = stocks.filter(s => s.market === '台股').reduce((sum, s) => sum + s.shares, 0);
  const weightOf = (v: number) => (totalValue > 0 ? (v / totalValue) * 100 : 0);
  const concentrated = stocks.filter(s => weightOf(s.valueTWD) >= CONCENTRATION_PCT);

  const exportCSV = () => {
    const today = localDateStr();
    if (view === 'stock') {
      downloadCSV(`持股合併_${today}.csv`, [
        ['代號', '名稱', '市場', '合計股數', '張/股', '分布證券戶', '均價(原幣)', '成本(TWD)', '市值(TWD)', '損益(TWD)', '報酬率%', '已收股利(TWD)', '含息報酬率%', '占比%'],
        ...stocks.map(s => {
          const profit = s.valueTWD - s.costTWD;
          return [
            shortSymbol(s.symbol), s.name, s.market, s.shares, formatQty(s.shares, s.market),
            s.platforms.map(p => `${p.platform} ${formatQty(p.shares, s.market)}`).join('; '),
            s.shares > 0 ? +(s.nativeCost / s.shares).toFixed(2) : 0,
            Math.round(s.costTWD), Math.round(s.valueTWD), Math.round(profit), +pct(profit, s.costTWD).toFixed(2),
            Math.round(s.dividendTWD), +pct(profit + s.dividendTWD, s.costTWD).toFixed(2), +weightOf(s.valueTWD).toFixed(2),
          ];
        }),
        ['合計', '', '', '', '', '', '', Math.round(totalCost), Math.round(totalValue), Math.round(totalProfit),
          +pct(totalProfit, totalCost).toFixed(2), Math.round(totalDividend), +pct(totalProfit + totalDividend, totalCost).toFixed(2), 100],
      ]);
    } else {
      downloadCSV(`證券戶總覽_${today}.csv`, [
        ['證券戶', '代號', '名稱', '股數', '成本(TWD)', '市值(TWD)', '損益(TWD)', '報酬率%', '已收股利(TWD)'],
        ...rows.flatMap(r => [
          ...r.holdings.map(h => {
            const profit = h.valueTWD - h.costTWD;
            return [r.platform, shortSymbol(h.symbol), h.name, h.shares, Math.round(h.costTWD), Math.round(h.valueTWD),
              Math.round(profit), +pct(profit, h.costTWD).toFixed(2), Math.round(h.dividendTWD)];
          }),
          [`${r.platform} 小計`, '', '', '', Math.round(r.costTWD), Math.round(r.valueTWD),
            Math.round(r.valueTWD - r.costTWD), +pct(r.valueTWD - r.costTWD, r.costTWD).toFixed(2), Math.round(r.dividendTWD)],
        ]),
        ['合計', '', '', '', Math.round(totalCost), Math.round(totalValue), Math.round(totalProfit),
          +pct(totalProfit, totalCost).toFixed(2), Math.round(totalDividend)],
      ]);
    }
  };

  const pieData = rows.filter(r => r.valueTWD > 0).map(r => ({ name: r.platform, value: r.valueTWD }));

  return (
    <div className="mt-8 bg-white rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap items-center gap-2">
        <Wallet className="w-4 h-4 text-indigo-600" />
        <h3 className="font-bold text-gray-900">證券戶總覽</h3>
        <span className="text-xs text-gray-400 ml-1">
          共 {rows.length} 個證券戶 · {stocks.length} 檔標的（金額皆為 TWD）
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex gap-1 p-0.5 bg-gray-100 rounded-lg">
            {([['account', '依證券戶'], ['stock', '依股票合併']] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  view === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={exportCSV}
            title="匯出目前檢視為 CSV（可用 Excel 開啟）"
            className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-600 border border-gray-200 rounded-lg bg-white hover:text-indigo-600 hover:border-indigo-200"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      {view === 'stock' && (
        <>
          {concentrated.length > 0 && (
            <div className="mx-4 sm:mx-6 mt-4 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-700">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                {concentrated.map(s => `${shortSymbol(s.symbol)}${s.name ? ` ${s.name}` : ''}（${weightOf(s.valueTWD).toFixed(1)}%）`).join('、')}
                {' '}單檔超過總市值 {CONCENTRATION_PCT}%，留意集中風險。
              </span>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-240">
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
                  const isConcentrated = weight >= CONCENTRATION_PCT;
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
                        <p className="text-emerald-600">{s.dividendTWD > 0 ? fmt(s.dividendTWD) : '—'}</p>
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
                    <p className="text-emerald-600">{totalDividend > 0 ? fmt(totalDividend) : '—'}</p>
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
      )}

      {view === 'account' && (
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
            <table className="w-full text-sm min-w-180">
              <thead>
                <tr className="text-xs text-gray-400 border-b border-gray-100">
                  <th className="text-left font-medium px-6 py-3">證券戶</th>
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
                      <td className="px-6 py-4">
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
                                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-gray-50 border border-gray-100"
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
                      <td className="px-3 py-4 text-right tabular-nums text-emerald-600">{r.dividendTWD > 0 ? fmt(r.dividendTWD) : '—'}</td>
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
                  <td className="px-6 py-4 text-gray-900">合計</td>
                  <td className="px-3 py-4 text-xs text-gray-500 font-normal">
                    {rows.length} 個證券戶 · {stocks.length} 檔標的
                  </td>
                  <td className="px-3 py-4 text-right tabular-nums text-gray-800">{fmt(totalCost)}</td>
                  <td className="px-3 py-4 text-right tabular-nums text-gray-900">{fmt(totalValue)}</td>
                  <td className={`px-3 py-4 text-right tabular-nums ${tone(totalProfit)}`}>{signed(totalProfit)}</td>
                  <td className="px-3 py-4 text-right tabular-nums text-emerald-600">{totalDividend > 0 ? fmt(totalDividend) : '—'}</td>
                  <td className={`px-6 py-4 text-right tabular-nums ${tone(totalProfit)}`}>{signedPct(pct(totalProfit, totalCost))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
