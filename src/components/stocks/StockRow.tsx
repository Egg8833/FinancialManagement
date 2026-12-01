"use client";
import { useState, memo } from 'react';
import { Pencil, Trash2, Check, X, ChevronDown, ChevronUp, ShieldCheck, FileText, Bell, BellRing, PlusCircle, MinusCircle } from 'lucide-react';
import { type StockItem, type StockQuote } from '../../context/AppContext';
import { useNameLookup } from '../../hooks/useNameLookup';
import { StockAvatar } from './StockAvatar';
import { MarketSelector } from './MarketSelector';
import { type Market, MARKET_BADGE, getMarket, toSymbol, sharesToUnit, unitToShares, maxCollateralUnits, normalizeCollateralShares } from '../../lib/stockUtils';
import {
  estimateFee, estimateSellTax, estimateSell, splitForSell, realizedProfit, weightedHoldingDays,
  annualize, formatQty, type AlertHit, type SellInput, type BuyInput,
} from '../../lib/stockCalc';
import { localDateStr } from '../../lib/dateUtils';
import { PLATFORM_DATALIST_ID } from './PlatformDatalist';

const SYMBOL_PLACEHOLDER: Record<Market, string> = {
  '台股': '如: 0050, 2330',
  '美股': '如: AAPL, TSLA',
  '其他': '如: BTC-USD',
};

type Mode = 'view' | 'edit' | 'sell' | 'buy';

const money = (n: number, digits = 0) => n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (n: number) => `${n >= 0 ? '+' : ''}${Math.round(n).toLocaleString()}`;
const tone = (n: number) => (n >= 0 ? 'text-rose-600' : 'text-emerald-600');

/** 數字輸入：使用者手動改過就不再被自動估算覆蓋 */
function useAutoNumber(auto: number) {
  const [manual, setManual] = useState<string | null>(null);
  return {
    value: manual ?? String(auto),
    num: manual != null ? Number(manual) || 0 : auto,
    set: (v: string) => setManual(v),
    reset: () => setManual(null),
    isManual: manual != null,
  };
}

function SellPanel({ item, price, currencySymbol, onConfirm, onCancel }: {
  item: StockItem; price: number; currencySymbol: string;
  onConfirm: (s: SellInput) => void; onCancel: () => void;
}) {
  const market = getMarket(item.symbol);
  const [shares, setShares] = useState(String(item.shares));
  const [sellPrice, setSellPrice] = useState(price ? String(price) : '');
  const [date, setDate] = useState(() => localDateStr());
  const s = Math.min(Math.max(0, Math.floor(Number(shares) || 0)), item.shares);
  const p = Number(sellPrice) || 0;
  const fee = useAutoNumber(estimateFee(item.symbol, s, p));
  const tax = useAutoNumber(estimateSellTax(item.symbol, s, p));
  const { soldCost } = splitForSell(item, s);
  const pnl = realizedProfit(soldCost, { shares: s, price: p, fee: fee.num, tax: tax.num });
  const valid = s > 0 && p > 0;

  return (
    <div className="p-6 bg-amber-50/60 border-t border-amber-100">
      <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-1.5">
        <MinusCircle className="w-4 h-4 text-amber-600" /> 賣出 {item.symbol}
        <span className="text-xs font-normal text-gray-400">持有 {formatQty(item.shares, market)}</span>
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <label className="text-xs text-gray-500">賣出股數
          <input type="number" min="1" max={item.shares} value={shares} onChange={e => setShares(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
          <span className="flex gap-1 mt-1">
            {[0.25, 0.5, 1].map(r => (
              <button key={r} type="button" onClick={() => setShares(String(Math.floor(item.shares * r)))} className="text-[10px] px-1.5 py-0.5 rounded bg-white border text-gray-500 hover:text-indigo-600">
                {r === 1 ? '全部' : `${r * 100}%`}
              </button>
            ))}
          </span>
        </label>
        <label className="text-xs text-gray-500">成交價（{currencySymbol}）
          <input type="number" step="any" value={sellPrice} onChange={e => setSellPrice(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
        <label className="text-xs text-gray-500">手續費{fee.isManual ? '' : '（自動估算）'}
          <input type="number" step="any" value={fee.value} onChange={e => fee.set(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
        <label className="text-xs text-gray-500">證交稅{tax.isManual ? '' : '（自動估算）'}
          <input type="number" step="any" value={tax.value} onChange={e => tax.set(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
        <label className="text-xs text-gray-500">賣出日期
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
        <span className="text-gray-500">分攤成本 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(soldCost)}</b></span>
        <span className="text-gray-500">實收 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(s * p - fee.num - tax.num)}</b></span>
        <span className="text-gray-500">已實現損益 <b className={`tabular-nums ${tone(pnl)}`}>{currencySymbol}{signed(pnl)}</b></span>
        {s < item.shares && s > 0 && (
          <span className="text-xs text-gray-400">賣出後剩 {formatQty(item.shares - s, market)}</span>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button disabled={!valid} onClick={() => onConfirm({ shares: s, price: p, fee: fee.num, tax: tax.num, date })} className="px-4 py-2 bg-amber-600 text-white rounded text-sm hover:bg-amber-700 disabled:opacity-40 flex items-center gap-1">
          <Check className="w-4 h-4" /> 確認賣出
        </button>
        <button onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300 flex items-center gap-1"><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}

function BuyPanel({ item, price, currencySymbol, onConfirm, onCancel }: {
  item: StockItem; price: number; currencySymbol: string;
  onConfirm: (b: BuyInput) => void; onCancel: () => void;
}) {
  const market = getMarket(item.symbol);
  const [qty, setQty] = useState('');
  const [buyPrice, setBuyPrice] = useState(price ? String(price) : '');
  const [date, setDate] = useState(() => localDateStr());
  const s = Math.max(0, Math.round(unitToShares(Number(qty) || 0, market)));
  const p = Number(buyPrice) || 0;
  const fee = useAutoNumber(estimateFee(item.symbol, s, p));
  const newShares = item.shares + s;
  const newCost = item.avgCost + s * p + fee.num;
  const valid = s > 0 && p > 0;

  return (
    <div className="p-6 bg-indigo-50/60 border-t border-indigo-100">
      <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-1.5">
        <PlusCircle className="w-4 h-4 text-indigo-600" /> 加碼 {item.symbol}
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <label className="text-xs text-gray-500">買入{market === '台股' ? '張數（可填小數，如 0.5）' : '股數'}
          <input type="number" step="any" min="0" value={qty} onChange={e => setQty(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
        <label className="text-xs text-gray-500">成交價（{currencySymbol}）
          <input type="number" step="any" value={buyPrice} onChange={e => setBuyPrice(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
        <label className="text-xs text-gray-500">手續費{fee.isManual ? '' : '（自動估算）'}
          <input type="number" step="any" value={fee.value} onChange={e => fee.set(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
        <label className="text-xs text-gray-500">買入日期
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="mt-1 w-full border rounded p-2 text-sm bg-white" />
        </label>
      </div>
      {valid && (
        <p className="mt-4 text-sm text-gray-500">
          加碼後 <b className="text-gray-800">{formatQty(newShares, market)}</b>，
          總成本 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(newCost)}</b>，
          均價 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(newCost / newShares, 2)}</b>
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button disabled={!valid} onClick={() => onConfirm({ shares: s, price: p, fee: fee.num, date })} className="px-4 py-2 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700 disabled:opacity-40 flex items-center gap-1">
          <Check className="w-4 h-4" /> 確認加碼
        </button>
        <button onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300 flex items-center gap-1"><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}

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
  onUpdate: (data: Partial<StockItem>) => void;
  onDelete: () => void;
  onSell: (sell: SellInput) => void;
  onBuy: (buy: BuyInput) => void;
}) {
  const [mode, setMode] = useState<Mode>('view');
  const [isExpanded, setIsExpanded] = useState(false);

  const [editMarket, setEditMarket] = useState<Market>(getMarket(item.symbol));
  const [editSymbolRaw, setEditSymbolRaw] = useState(
    item.symbol.endsWith('.TW') ? item.symbol.slice(0, -3) : item.symbol
  );
  const [editPlatform, setEditPlatform] = useState(item.platform || '');
  const [editShares, setEditShares] = useState(item.shares.toString());
  const [editAvgCost, setEditAvgCost] = useState(item.avgCost.toString());
  // 欄位以顯示單位輸入（台股為「張」、美股為「股」）；舊版誤以股數初始化，造成儲存時乘上 1000
  const [editCollateralShares, setEditCollateralShares] = useState(
    Math.floor(sharesToUnit(item.collateralShares ?? 0, getMarket(item.symbol)).value).toString()
  );
  const [editNotes, setEditNotes] = useState(item.notes || '');
  const [editPurchaseDate, setEditPurchaseDate] = useState(item.purchaseDate || '');

  const editSymbolFull = toSymbol(editSymbolRaw, editMarket);
  const editNamePreview = useNameLookup(editSymbolRaw ? editSymbolFull : '');

  const handleSave = () => {
    const totalShares = Number(editShares) || 0;
    const collateral = normalizeCollateralShares(unitToShares(Number(editCollateralShares) || 0, editMarket), totalShares, editMarket);
    onUpdate({
      symbol: editSymbolFull,
      platform: editPlatform.trim(),
      shares: totalShares,
      avgCost: Number(editAvgCost) || 0,
      collateralShares: collateral,
      notes: editNotes.trim(),
      purchaseDate: editPurchaseDate || undefined,
    });
    setMode('view');
  };

  const currentPrice = quote?.price || 0;
  const isUSD = quote ? quote.currency === 'USD' : getMarket(item.symbol) !== '台股';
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
      <div className="p-6 bg-gray-50">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-sm font-bold text-gray-700">編輯標的</h4>
          <button onClick={onDelete} className="p-1.5 text-rose-600 hover:bg-rose-100 rounded transition-colors" title="直接移除（不計稅費，移至歷史持有）">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <div className="mb-4">
          <label className="block text-xs text-gray-500 mb-1.5">市場</label>
          <MarketSelector value={editMarket} onChange={setEditMarket} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">代號</label>
            <input
              type="text"
              placeholder={SYMBOL_PLACEHOLDER[editMarket]}
              value={editSymbolRaw}
              onChange={e => setEditSymbolRaw(e.target.value)}
              className="w-full border rounded p-2 text-sm"
            />
            {editSymbolRaw && (
              <p className="text-[10px] mt-1 text-indigo-500 font-medium">
                {editSymbolFull}{editNamePreview ? ` · ${editNamePreview}` : ''}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">平台</label>
            <input type="text" list={PLATFORM_DATALIST_ID} placeholder="如: 元大、永豐、複委託（可點選帶入）" value={editPlatform} onChange={e => setEditPlatform(e.target.value)} className="w-full border rounded p-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">股數（以「股」計）</label>
            <input type="number" value={editShares} onChange={e => setEditShares(e.target.value)} className="w-full border rounded p-2 text-sm" />
            {editMarket === '台股' && Number(editShares) > 0 && (
              <p className="text-[10px] mt-1 text-gray-400 tabular-nums">= {(Number(editShares) / 1000).toLocaleString()} 張</p>
            )}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">總成本（全部買入金額）</label>
            <input type="number" value={editAvgCost} onChange={e => setEditAvgCost(e.target.value)} className="w-full border rounded p-2 text-sm" />
            {Number(editShares) > 0 && Number(editAvgCost) > 0 && (
              <p className="text-[10px] mt-1 text-gray-400 tabular-nums">
                平均每股 {(Number(editAvgCost) / Number(editShares)).toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">購買日期</label>
            <input type="date" value={editPurchaseDate} onChange={e => setEditPurchaseDate(e.target.value)} className="w-full border rounded p-2 text-sm" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1">備註</label>
            <input type="text" placeholder="如: 長期持有, 定期定額" value={editNotes} onChange={e => setEditNotes(e.target.value)} className="w-full border rounded p-2 text-sm" />
          </div>
          {enablePledgeTracking && (
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                擔保品（{editMarket === '台股' ? '整張計，0 表示無' : '股，0 表示無'}）
              </label>
              <input
                type="number"
                min="0"
                step="1"
                max={maxCollateralUnits(Number(editShares) || 0, editMarket)}
                placeholder="0"
                value={editCollateralShares}
                onChange={e => {
                  const max = maxCollateralUnits(Number(editShares) || 0, editMarket);
                  const val = Math.max(0, Math.min(Math.floor(Number(e.target.value) || 0), max));
                  setEditCollateralShares(val.toString());
                }}
                className="w-full border rounded p-2 text-sm"
              />
              {editMarket === '台股' && (
                <p className="text-[10px] text-gray-400 mt-1">
                  台股質押只能整張（1 張 = 1,000 股），目前持股最多可設 {maxCollateralUnits(Number(editShares) || 0, editMarket)} 張
                </p>
              )}
            </div>
          )}
        </div>
        <div className="mt-4 flex gap-2">
          <button onClick={handleSave} className="px-4 py-2 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700 flex items-center gap-1"><Check className="w-4 h-4" /> 儲存</button>
          <button onClick={() => setMode('view')} className="px-4 py-2 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300 flex items-center gap-1"><X className="w-4 h-4" /> 取消</button>
        </div>
      </div>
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
                  擔保品 {sharesToUnit(item.collateralShares, market).value.toLocaleString()} {sharesToUnit(item.collateralShares, market).unit}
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
              <span className="text-xs text-gray-500">{formatQty(item.shares, market)}</span>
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
            <p className="text-base font-semibold text-gray-900 tabular-nums">{Math.round(costTWD).toLocaleString()}</p>
            <p className="text-sm text-gray-400 mt-0.5 tabular-nums">
              均價 {currencySymbol}{money(avgPricePerShare, 2)}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-400 mb-1">總市值 (TWD)</p>
            <p className="text-base font-semibold text-gray-900 tabular-nums">{Math.round(valueTWD).toLocaleString()}</p>
            <p className="text-sm text-gray-400 mt-0.5 tabular-nums">{portfolioWeight.toFixed(1)}%</p>
          </div>

          <div>
            <p className="text-xs text-gray-400 mb-1">未實現損益</p>
            {quote ? (
              <>
                <p className={`text-base font-bold tabular-nums ${tone(profit)}`}>{signed(profit * rate)}</p>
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
          onConfirm={s => { onSell(s); setMode('view'); }} onCancel={() => setMode('view')} />
      )}
      {mode === 'buy' && (
        <BuyPanel item={item} price={currentPrice} currencySymbol={currencySymbol}
          onConfirm={b => { onBuy(b); setMode('view'); }} onCancel={() => setMode('view')} />
      )}

      {isExpanded && (
        <div className="px-4 sm:px-6 pb-5 bg-gray-50/60 border-t border-gray-100">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-4">
            <div>
              <p className="text-xs text-gray-400 mb-1">均價 (每股成本)</p>
              <p className="text-sm font-semibold text-gray-800">{currencySymbol}{money(avgPricePerShare, 2)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">總成本</p>
              <p className="text-sm font-semibold text-gray-800">{currencySymbol}{item.avgCost.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">持股張/股數</p>
              <p className="text-sm font-semibold text-gray-800">{formatQty(item.shares, market)}</p>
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
                  淨損益 {currencySymbol}{signed(sellEst.netProfit)}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  手續費 {money(sellEst.fee)} + 證交稅 {money(sellEst.tax)}
                </p>
              </div>
            )}
            <div>
              <p className="text-xs text-gray-400 mb-1">已收股利 (TWD)</p>
              <p className="text-sm font-semibold text-emerald-600">{dividendTWD > 0 ? Math.round(dividendTWD).toLocaleString() : '—'}</p>
            </div>
            {quote && (
              <div>
                <p className="text-xs text-gray-400 mb-1">含息總報酬 (TWD)</p>
                <p className={`text-sm font-semibold ${tone(totalReturnTWD)}`}>
                  {signed(totalReturnTWD)} <span className="text-xs">({totalReturnPct >= 0 ? '+' : ''}{totalReturnPct.toFixed(2)}%)</span>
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
                    / {sharesToUnit(item.shares, market).value.toLocaleString()} {sharesToUnit(item.shares, market).unit}
                  </span>
                </div>
                {!!item.collateralShares && item.collateralShares < item.shares && (
                  <p className="text-[10px] text-amber-600 mt-1">
                    非擔保品: {sharesToUnit(item.shares - item.collateralShares, market).value.toLocaleString()} {sharesToUnit(0, market).unit}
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
                        <td className="text-right py-1.5 px-3">{formatQty(t.shares, market)}</td>
                        <td className="text-right py-1.5 px-3">{currencySymbol}{money(t.price, 2)}</td>
                        <td className="text-right py-1.5 px-3">{money(t.fee)}</td>
                        <td className="text-right py-1.5 pl-3">{currencySymbol}{money(t.shares * t.price + t.fee)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-gray-400 mt-1">部分賣出後成本依比例扣除，買入紀錄保留原始成交以計算加權持有期間。</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
