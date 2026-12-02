"use client";
import { ShieldCheck, FileText, Bell } from 'lucide-react';
import type { StockItem, StockQuote } from '../../types';
import { type Market, sharesToUnit, unitToShares, maxCollateralUnits, normalizeCollateralShares } from '../../lib/stockUtils';
import { formatQty, type estimateSell } from '../../lib/stockCalc';
import { money, tone } from './stockFormat';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { MASK } from '../../lib/moneyFormat';

/** 持倉列展開後的詳情:成本拆解、含息報酬、擔保品、到價提醒、買入紀錄 */
export function StockRowDetails({
  item, quote, market, currencySymbol, avgPricePerShare, changePercent,
  sellEst, dividendTWD, totalReturnTWD, totalReturnPct, annualized,
  enablePledgeTracking, onUpdate,
}: {
  item: StockItem;
  quote?: StockQuote;
  market: Market;
  currencySymbol: string;
  avgPricePerShare: number;
  changePercent: number;
  sellEst: ReturnType<typeof estimateSell> | null;
  dividendTWD: number;
  totalReturnTWD: number;
  totalReturnPct: number;
  annualized: number | null;
  enablePledgeTracking: boolean;
  onUpdate: (data: Partial<StockItem>) => void;
}) {
  const f = useMoneyFormat();
  const qty = (n: number) => (f.show ? formatQty(n, market) : MASK);
  return (
    <div className="px-4 sm:px-6 pb-5 bg-gray-50/60 border-t border-gray-100">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-4">
        <div>
          <p className="text-xs text-gray-400 mb-1">均價 (每股成本)</p>
          <p className="text-sm font-semibold text-gray-800">{currencySymbol}{money(avgPricePerShare, 2)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400 mb-1">總成本</p>
          <p className="text-sm font-semibold text-gray-800">{currencySymbol}{f.num(item.avgCost)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400 mb-1">持股張/股數</p>
          <p className="text-sm font-semibold text-gray-800">{qty(item.shares)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400 mb-1">市場 / 平台</p>
          <p className="text-sm font-semibold text-gray-800">
            {market}{item.platform ? ` · ${item.platform}` : ''}
          </p>
        </div>

        {sellEst && (
          <div>
            <p className="text-xs text-gray-400 mb-1">若現在全部賣出</p>
            <p className={`text-sm font-semibold ${tone(sellEst.netProfit)}`}>
              淨損益 {currencySymbol}{f.signed(sellEst.netProfit)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">
              手續費 {f.num(sellEst.fee)} + 證交稅 {f.num(sellEst.tax)}
            </p>
          </div>
        )}
        <div>
          <p className="text-xs text-gray-400 mb-1">已收股利 (TWD)</p>
          <p className="text-sm font-semibold text-emerald-600">{dividendTWD > 0 ? f.num(dividendTWD) : '—'}</p>
        </div>
        {quote && (
          <div>
            <p className="text-xs text-gray-400 mb-1">含息總報酬 (TWD)</p>
            <p className={`text-sm font-semibold ${tone(totalReturnTWD)}`}>
              {f.signed(totalReturnTWD)} <span className="text-xs">({totalReturnPct >= 0 ? '+' : ''}{totalReturnPct.toFixed(2)}%)</span>
            </p>
          </div>
        )}
        <div>
          <p className="text-xs text-gray-400 mb-1">年化報酬（含息）</p>
          <p className={`text-sm font-semibold ${annualized == null ? 'text-gray-400' : tone(annualized)}`}>
            {annualized == null ? (item.purchaseDate || item.trades?.length ? '—' : '未設購買日') : `${annualized >= 0 ? '+' : ''}${(annualized * 100).toFixed(2)}%`}
          </p>
        </div>

        {enablePledgeTracking && (
          <div>
            <p className="text-xs text-gray-400 mb-1 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />擔保品
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="1"
                max={maxCollateralUnits(item.shares, market)}
                value={Math.floor(sharesToUnit(item.collateralShares ?? 0, market).value)}
                onChange={e => {
                  const raw = normalizeCollateralShares(
                    unitToShares(Math.floor(Number(e.target.value) || 0), market), item.shares, market,
                  );
                  onUpdate({ collateralShares: raw });
                }}
                className="w-20 border rounded px-2 py-1 text-sm font-semibold text-amber-700 bg-amber-50 border-amber-200"
              />
              <span className="text-xs text-gray-500">{sharesToUnit(0, market).unit}</span>
              <span className="text-xs text-gray-400">
                / {f.show ? `${sharesToUnit(item.shares, market).value.toLocaleString()} ${sharesToUnit(item.shares, market).unit}` : MASK}
              </span>
            </div>
            {!!item.collateralShares && item.collateralShares < item.shares && (
              <p className="text-[10px] text-amber-600 mt-1">
                非擔保品: {f.show ? `${sharesToUnit(item.shares - item.collateralShares, market).value.toLocaleString()} ${sharesToUnit(0, market).unit}` : MASK}
              </p>
            )}
          </div>
        )}

        <div className="col-span-2">
          <p className="text-xs text-gray-400 mb-1 flex items-center gap-1"><Bell className="w-3 h-3" />到價提醒（{currencySymbol}，空白表示不提醒）</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
            <span>目標價 ≥</span>
            <input
              type="number" step="any" min="0" placeholder="—"
              defaultValue={item.alertAbove ?? ''}
              onBlur={e => onUpdate({ alertAbove: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })}
              className="w-24 border rounded px-2 py-1 text-sm bg-white"
            />
            <span className="ml-2">停損價 ≤</span>
            <input
              type="number" step="any" min="0" placeholder="—"
              defaultValue={item.alertBelow ?? ''}
              onBlur={e => onUpdate({ alertBelow: Number(e.target.value) > 0 ? Number(e.target.value) : undefined })}
              className="w-24 border rounded px-2 py-1 text-sm bg-white"
            />
          </div>
        </div>

        {quote && (
          <div>
            <p className="text-xs text-gray-400 mb-1">今日漲跌幅</p>
            <p className={`text-sm font-semibold ${changePercent >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {changePercent >= 0 ? '+' : ''}{changePercent.toFixed(2)}%
            </p>
          </div>
        )}
        {item.purchaseDate && (
          <div>
            <p className="text-xs text-gray-400 mb-1">購買日期</p>
            <p className="text-sm font-semibold text-gray-800">{item.purchaseDate}</p>
          </div>
        )}
        {item.notes && (
          <div className="col-span-2">
            <p className="text-xs text-gray-400 mb-1 flex items-center gap-1"><FileText className="w-3 h-3" />備註</p>
            <p className="text-sm text-gray-700">{item.notes}</p>
          </div>
        )}
      </div>

      {!!item.trades?.length && (
        <div className="mt-5">
          <p className="text-xs text-gray-400 mb-2">買入紀錄</p>
          <div className="overflow-x-auto">
            <table className="text-xs w-full min-w-105">
              <thead>
                <tr className="text-gray-400">
                  <th className="text-left font-medium py-1 pr-3">日期</th>
                  <th className="text-right font-medium py-1 px-3">數量</th>
                  <th className="text-right font-medium py-1 px-3">成交價</th>
                  <th className="text-right font-medium py-1 px-3">手續費</th>
                  <th className="text-right font-medium py-1 pl-3">金額</th>
                </tr>
              </thead>
              <tbody>
                {item.trades.map(t => (
                  <tr key={t.id} className="border-t border-gray-100 text-gray-700 tabular-nums">
                    <td className="py-1.5 pr-3">{t.date}</td>
                    <td className="text-right py-1.5 px-3">{qty(t.shares)}</td>
                    <td className="text-right py-1.5 px-3">{currencySymbol}{money(t.price, 2)}</td>
                    <td className="text-right py-1.5 px-3">{f.num(t.fee)}</td>
                    <td className="text-right py-1.5 pl-3">{currencySymbol}{f.num(t.shares * t.price + t.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] text-gray-400 mt-1">部分賣出後成本依比例扣除，買入紀錄保留原始成交以計算加權持有期間。</p>
        </div>
      )}
    </div>
  );
}
