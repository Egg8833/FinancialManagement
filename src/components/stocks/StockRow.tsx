"use client";
import { useState, memo } from 'react';
import { Pencil, ChevronDown, ChevronUp, ShieldCheck, BellRing } from 'lucide-react';
import type { StockItem, StockQuote } from '../../types';
import { StockAvatar } from './StockAvatar';
import { MARKET_BADGE, getMarket, sharesToUnit } from '../../lib/stockUtils';
import { isUSDPosition, estimateSell, weightedHoldingDays, annualize, formatQty, type AlertHit, type SellInput, type BuyInput } from '../../lib/stockCalc';
import { money, tone } from './stockFormat';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { MASK } from '../../lib/moneyFormat';
import { SellPanel, BuyPanel } from './TradePanels';
import { StockEditForm } from './StockEditForm';
import { StockRowDetails } from './StockRowDetails';

type Mode = 'view' | 'edit' | 'sell' | 'buy';

export const StockRow = memo(function StockRow({
  item,
  quote,
  usdToTwd,
  totalPortfolioTWD,
  enablePledgeTracking,
  dividendTWD,
  alertHit,
  onUpdate,
  onDelete,
  onSell,
  onBuy,
}: {
  item: StockItem;
  quote?: StockQuote;
  usdToTwd: number;
  totalPortfolioTWD: number;
  enablePledgeTracking: boolean;
  /** 此持倉分攤到的已收現金股利（TWD） */
  dividendTWD: number;
  alertHit: AlertHit;
  // callback 帶 id,讓父層可傳入穩定參考,memo 才有效(不必為每列建立新的箭頭函式)
  onUpdate: (id: string, data: Partial<StockItem>) => void;
  onDelete: (id: string, symbol: string) => void;
  onSell: (id: string, sell: SellInput) => void;
  onBuy: (id: string, buy: BuyInput) => void;
}) {
  const [mode, setMode] = useState<Mode>('view');
  const [isExpanded, setIsExpanded] = useState(false);
  const f = useMoneyFormat();

  const currentPrice = quote?.price || 0;
  const isUSD = isUSDPosition(item.symbol, quote);
  const rate = isUSD ? usdToTwd : 1;
  const currencySymbol = isUSD ? '$' : 'NT$';

  const totalCost = item.avgCost;
  const totalValue = item.shares * currentPrice;
  const profit = totalValue - totalCost;
  const profitPercent = totalCost > 0 ? (profit / totalCost) * 100 : 0;

  const valueTWD = totalValue * rate;
  const costTWD = totalCost * rate;
  const portfolioWeight = totalPortfolioTWD > 0 ? (valueTWD / totalPortfolioTWD) * 100 : 0;
  const changePercent = quote?.changePercent || 0;
  const market = getMarket(item.symbol);
  const displayName = quote?.shortName || item.symbol;
  const avgPricePerShare = item.shares > 0 ? item.avgCost / item.shares : 0;

  // 若現在全部賣出（扣手續費、證交稅）
  const sellEst = quote ? estimateSell(item, currentPrice) : null;
  // 含息總報酬（TWD）
  const totalReturnTWD = profit * rate + dividendTWD;
  const totalReturnPct = costTWD > 0 ? (totalReturnTWD / costTWD) * 100 : 0;
  const annualized = quote && costTWD > 0 ? annualize(totalReturnTWD / costTWD, weightedHoldingDays(item)) : null;

  if (mode === 'edit') {
    return (
      <StockEditForm
        item={item}
        enablePledgeTracking={enablePledgeTracking}
        onSave={data => { onUpdate(item.id, data); setMode('view'); }}
        onCancel={() => setMode('view')}
        onDelete={() => onDelete(item.id, item.symbol)}
      />
    );
  }

  return (
    <div className={`border-b border-gray-100 last:border-0 ${alertHit ? 'bg-amber-50/40' : ''}`}>
      {/* 三區塊：名稱（固定寬）｜數字 4 欄（平均分配）｜按鈕（不縮）；xl 以下改為上下堆疊 */}
      <div className="px-4 sm:px-6 py-4 flex flex-col xl:flex-row xl:items-center gap-3 xl:gap-6 hover:bg-slate-50 transition-colors group">
        <div className="flex items-start gap-4 xl:w-56 xl:shrink-0 min-w-0">
          <StockAvatar symbol={item.symbol} market={market} displayName={displayName} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-gray-900 text-lg leading-tight">
                {item.symbol.endsWith('.TW') ? item.symbol.slice(0, -3) : item.symbol}
              </h4>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${MARKET_BADGE[market]}`}>
                {market}
              </span>
              {enablePledgeTracking && !!item.collateralShares && (
                <span className="flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold bg-amber-100 text-amber-700">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  擔保品 {f.show ? `${sharesToUnit(item.collateralShares, market).value.toLocaleString()} ${sharesToUnit(item.collateralShares, market).unit}` : MASK}
                </span>
              )}
              {alertHit && (
                <span className={`flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold ${alertHit === 'above' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  <BellRing className="w-2.5 h-2.5" />
                  {alertHit === 'above' ? `達目標價 ${item.alertAbove}` : `跌破停損 ${item.alertBelow}`}
                </span>
              )}
            </div>
            {displayName && (
              <p className="text-xs text-gray-400 mt-0.5">{displayName}</p>
            )}
            <div className="flex items-center gap-2 mt-1">
              {item.platform && (
                <>
                  <span className="text-xs text-gray-500">{item.platform}</span>
                  <span className="text-xs text-gray-300">|</span>
                </>
              )}
              <span className="text-xs text-gray-500">{f.show ? formatQty(item.shares, market) : MASK}</span>
            </div>
          </div>
        </div>

        {/* 手機：2 欄精簡格；平板以上：4 欄 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 flex-1 min-w-0 items-start">
          <div>
            <p className="text-xs text-gray-400 mb-1">現價</p>
            {quote ? (
              <>
                <p className="text-base font-semibold text-gray-900 tabular-nums">{currencySymbol}{money(currentPrice, 2)}</p>
                <p className={`text-sm font-medium mt-0.5 tabular-nums ${changePercent >= 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                  {changePercent >= 0 ? '+' : ''}{changePercent.toFixed(2)}%
                </p>
              </>
            ) : (
              <>
                <p className="text-base text-gray-400">載入中...</p>
                <p className="text-sm text-transparent mt-0.5">-</p>
              </>
            )}
          </div>

          <div>
            <p className="text-xs text-gray-400 mb-1">成本 (TWD)</p>
            <p className="text-base font-semibold text-gray-900 tabular-nums">{f.num(costTWD)}</p>
            <p className="text-sm text-gray-400 mt-0.5 tabular-nums">
              均價 {currencySymbol}{money(avgPricePerShare, 2)}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400 mb-1">總市值 (TWD)</p>
            <p className="text-base font-semibold text-gray-900 tabular-nums">{f.num(valueTWD)}</p>
            <p className="text-sm text-gray-400 mt-0.5 tabular-nums">{portfolioWeight.toFixed(1)}%</p>
          </div>

          <div>
            <p className="text-xs text-gray-400 mb-1">未實現損益</p>
            {quote ? (
              <>
                <p className={`text-base font-bold tabular-nums ${tone(profit)}`}>{f.signed(profit * rate)}</p>
                <p className={`text-sm font-medium mt-0.5 tabular-nums ${profitPercent >= 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                  {profitPercent >= 0 ? '+' : ''}{profitPercent.toFixed(2)}%
                  {dividendTWD > 0 && (
                    <span className="block text-[11px] text-gray-400 font-normal">含息 {totalReturnPct >= 0 ? '+' : ''}{totalReturnPct.toFixed(2)}%</span>
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="text-base text-gray-400">-</p>
                <p className="text-sm text-transparent mt-0.5">-</p>
              </>
            )}
          </div>
        </div>

        <div className="flex gap-2 justify-end shrink-0">
            <button
              onClick={() => setIsExpanded(v => !v)}
              className="p-2 border border-gray-200 text-gray-500 rounded-lg hover:bg-gray-50 transition-colors"
              title={isExpanded ? '收起詳情' : '展開詳情'}
            >
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMode(mode === 'buy' ? 'view' : 'buy')}
              className="px-3 py-2 border border-gray-200 text-gray-600 rounded-lg text-sm hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
            >
              加碼
            </button>
            <button
              onClick={() => setMode(mode === 'sell' ? 'view' : 'sell')}
              className="px-3 py-2 border border-gray-200 text-gray-600 rounded-lg text-sm hover:bg-amber-50 hover:text-amber-700 transition-colors"
            >
              賣出
            </button>
            <button
              onClick={() => setMode('edit')}
              className="px-3 py-2 border border-indigo-200 text-indigo-600 rounded-lg text-sm font-medium hover:bg-indigo-50 transition-colors flex items-center gap-1"
            >
              <Pencil className="w-3.5 h-3.5" /> 編輯
            </button>
        </div>
      </div>

      {mode === 'sell' && (
        <SellPanel item={item} price={currentPrice} currencySymbol={currencySymbol}
          onConfirm={s => { onSell(item.id, s); setMode('view'); }} onCancel={() => setMode('view')} />
      )}
      {mode === 'buy' && (
        <BuyPanel item={item} price={currentPrice} currencySymbol={currencySymbol}
          onConfirm={b => { onBuy(item.id, b); setMode('view'); }} onCancel={() => setMode('view')} />
      )}

      {isExpanded && (
        <StockRowDetails
          item={item} quote={quote} market={market} currencySymbol={currencySymbol}
          avgPricePerShare={avgPricePerShare} changePercent={changePercent}
          sellEst={sellEst} dividendTWD={dividendTWD}
          totalReturnTWD={totalReturnTWD} totalReturnPct={totalReturnPct} annualized={annualized}
          enablePledgeTracking={enablePledgeTracking} onUpdate={data => onUpdate(item.id, data)}
        />
      )}
    </div>
  );
});
