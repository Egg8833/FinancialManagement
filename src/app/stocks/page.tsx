"use client";

import { useState, useCallback, useRef, useEffect } from 'react';
import { Plus, RotateCcw, ArrowUpDown } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import type { StockItem, SoldStockItem } from '../../types';
import { removeById, restoreInto } from '../../lib/undo';
import { useToast } from '../../context/ToastContext';
import dynamic from 'next/dynamic';
import { StockRow } from '../../components/stocks/StockRow';
import { AddStockForm } from '../../components/stocks/AddStockForm';
import { PriceAlertBanner } from '../../components/stocks/PriceAlertBanner';
import { StocksSummaryCards } from '../../components/stocks/StocksSummaryCards';
import { getMarket } from '../../lib/stockUtils';
import {
  positionTWD, estimateSell, cashDividendsBySymbolTWD, allocateDividends, checkPriceAlert,
  marketOpenStatus, splitForSell, realizedProfit, applyBuy, isUSDPosition, formatQty,
  type SellInput, type BuyInput,
} from '../../lib/stockCalc';
import { ChartSkeleton } from '../../components/ui/Skeleton';
import { StocksDividendTab } from '../../components/stocks/StocksDividendTab';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { SoldStocksTable } from '../../components/stocks/SoldStocksTable';
import { PlatformDatalist } from '../../components/stocks/PlatformDatalist';
import { QUOTE_SOURCE_NOTICE } from '../../lib/siteInfo';
import { PageIntro } from '../../components/ui/PageIntro';
import { Term } from '../../components/ui/Term';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useDividendSync } from '../../hooks/useDividendSync';


const StocksPerformanceTab = dynamic(
  () => import('../../components/StocksPerformanceTab').then(m => ({ default: m.StocksPerformanceTab })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
const PortfolioRebalance = dynamic(
  () => import('../../components/PortfolioRebalance').then(m => ({ default: m.PortfolioRebalance })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
const PortfolioTrendChart = dynamic(
  () => import('../../components/stocks/PortfolioTrendChart').then(m => ({ default: m.PortfolioTrendChart })),
  { loading: () => <ChartSkeleton height="h-40" />, ssr: false }
);
const BrokerageSummary = dynamic(
  () => import('../../components/stocks/BrokerageSummary').then(m => ({ default: m.BrokerageSummary })),
  { loading: () => <ChartSkeleton height="h-40" />, ssr: false }
);
const MarketOverview = dynamic(
  () => import('../../components/stocks/MarketOverview').then(m => ({ default: m.MarketOverview })),
  { loading: () => <ChartSkeleton height="h-28" />, ssr: false }
);
const StockSectorChart = dynamic(
  () => import('../../components/StockSectorChart').then(m => ({ default: m.StockSectorChart })),
  { loading: () => <ChartSkeleton height="h-40" />, ssr: false }
);

const PLATFORM_COLORS = [
  { bar: 'bg-indigo-400', text: 'text-indigo-700', bg: 'bg-indigo-50', border: 'border-indigo-100' },
  { bar: 'bg-emerald-400', text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-100' },
  { bar: 'bg-blue-400',    text: 'text-blue-700',    bg: 'bg-blue-50',    border: 'border-blue-100'    },
  { bar: 'bg-violet-400',  text: 'text-violet-700',  bg: 'bg-violet-50',  border: 'border-violet-100'  },
  { bar: 'bg-orange-400',  text: 'text-orange-700',  bg: 'bg-orange-50',  border: 'border-orange-100'  },
  { bar: 'bg-rose-400',    text: 'text-rose-700',    bg: 'bg-rose-50',    border: 'border-rose-100'    },
];

export default function StocksPage() {
  const { usdToTwd, enablePledgeTracking } = useSettingsContext();
  const f = useMoneyFormat();
  // 進股票頁就在背景同步股利,持倉的已收股利、含息報酬不必先開「績效」分頁
  useDividendSync({ auto: true });
  const {
    stockItems, setStockItems, stockQuotes, refreshQuotes, lastUpdated, dividendRecords,
    soldStocks, setSoldStocks, marketQuotes,
  } = useStockContext();
  const { toast, undoToast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'holdings' | 'performance' | 'dividends' | 'history'>('holdings');
  // 支援 /stocks#dividends 這類連結直接開啟指定分頁(例如首頁「即將配息」)
  useEffect(() => {
    const tab = window.location.hash.slice(1);
    if (tab === 'performance' || tab === 'dividends' || tab === 'history') setActiveTab(tab);
  }, []);

  const quotesLoading = stockItems.length > 0 && lastUpdated === '';

  const [sortKey, setSortKey] = useState<'default' | 'value' | 'profit' | 'return' | 'change'>('default');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [marketFilter, setMarketFilter] = useState<'all' | '台股' | '海外'>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshQuotes();
    setTimeout(() => setIsRefreshing(false), 500);
  };


  let totalCostTWD = 0;
  let totalValueTWD = 0;
  let todayChangeTWD = 0;
  let sellCostsTWD = 0; // 若全部賣出的手續費 + 證交稅

  for (const item of stockItems) {
    const quote = stockQuotes[item.symbol];
    const { costTWD, valueTWD, rate } = positionTWD(item, quote, usdToTwd);
    totalCostTWD += costTWD;
    totalValueTWD += valueTWD;
    if (quote) {
      const prevClose = quote.price / (1 + quote.changePercent / 100);
      todayChangeTWD += (quote.price - prevClose) * item.shares * rate;
      const est = estimateSell(item, quote.price);
      sellCostsTWD += (est.fee + est.tax) * rate;
    }
  }

  const totalProfitTWD = totalValueTWD - totalCostTWD;
  const profitPercent = totalCostTWD > 0 ? (totalProfitTWD / totalCostTWD) * 100 : 0;

  // 已收現金股利：只計目前仍持有的代號，依股數分攤到各證券戶
  const dividendsBySymbol = cashDividendsBySymbolTWD(dividendRecords, usdToTwd);
  const dividendByItem = allocateDividends(stockItems, dividendsBySymbol);
  const totalDividendsTWD = Array.from(dividendByItem.values()).reduce((s, v) => s + v, 0);
  const totalReturnTWD = totalProfitTWD + totalDividendsTWD;
  const totalReturnPct = totalCostTWD > 0 ? (totalReturnTWD / totalCostTWD) * 100 : 0;

  // 到價提醒
  const alertHits = stockItems
    .map(item => ({ item, hit: checkPriceAlert(item, stockQuotes[item.symbol]) }))
    .filter((a): a is { item: StockItem; hit: 'above' | 'below' } => a.hit !== null);

  const marketStatus = marketOpenStatus();
  const heldTW = stockItems.some(i => getMarket(i.symbol) === '台股');
  const heldUS = stockItems.some(i => getMarket(i.symbol) !== '台股');

  // 最新持股/報價:讓下方 handler 保持穩定參考(StockRow 為 memo 元件)
  const latest = useRef({ stockItems, stockQuotes });
  latest.current = { stockItems, stockQuotes };

  const handleAdd = useCallback((item: StockItem) => {
    setStockItems(prev => [...prev, item]);
    setIsAdding(false);
  }, [setStockItems]);

  // 刪除 = 移到「歷史持有」;可在 toast 按「復原」放回原位置
  const handleDelete = useCallback((id: string, symbol: string) => {
    const { removed: item, index } = removeById(latest.current.stockItems, id);
    if (!item) return;
    const quote = latest.current.stockQuotes[item.symbol];
    const sold: SoldStockItem = {
      ...item,
      removedDate: new Date().toISOString(),
      exitPrice: quote?.price,
      exitCurrency: quote?.currency,
    };
    setSoldStocks(prev => [sold, ...prev]);
    setStockItems(prev => prev.filter(i => i.id !== id));
    undoToast(`已將「${symbol}」移至歷史持有`, () => {
      setSoldStocks(prev => prev.filter(s => !(s.id === item.id && s.removedDate === sold.removedDate)));
      setStockItems(prev => restoreInto(prev, item, index));
    });
  }, [setSoldStocks, setStockItems, undoToast]);

  // 賣出（可部分）：成本依股數比例分攤，賣出部分寫入歷史持有並記錄稅費
  const handleSell = useCallback((id: string, sell: SellInput) => {
    const item = latest.current.stockItems.find(i => i.id === id);
    if (!item || sell.shares <= 0) return;
    const { soldCost, remaining } = splitForSell(item, sell.shares);
    const soldShares = Math.min(sell.shares, item.shares);
    const quote = latest.current.stockQuotes[item.symbol];
    const sold: SoldStockItem = {
      ...item,
      id: remaining ? `${item.id}-s${Date.now()}` : item.id,
      shares: soldShares,
      avgCost: soldCost,
      collateralShares: 0,
      removedDate: new Date(`${sell.date}T12:00:00`).toISOString(),
      exitPrice: sell.price,
      exitCurrency: quote?.currency ?? (isUSDPosition(item.symbol) ? 'USD' : 'TWD'),
      kind: 'sell',
      sellFee: sell.fee,
      sellTax: sell.tax,
    };
    setSoldStocks(prev => [sold, ...prev]);
    setStockItems(prev => remaining
      ? prev.map(i => i.id === id ? remaining : i)
      : prev.filter(i => i.id !== id));
    const pnl = realizedProfit(soldCost, { ...sell, shares: soldShares });
    // 隱藏金額時不在提示裡露出股數與損益
    toast(f.show
      ? `已賣出 ${item.symbol} ${formatQty(soldShares, getMarket(item.symbol))}，已實現 ${f.signed(pnl)}`
      : `已賣出 ${item.symbol}`, 'success');
  }, [setSoldStocks, setStockItems, toast, f]);

  const handleBuy = useCallback((id: string, buy: BuyInput) => {
    setStockItems(prev => prev.map(i => i.id === id ? applyBuy(i, buy, () => crypto.randomUUID()) : i));
    toast('已加碼並更新均價', 'success');
  }, [setStockItems, toast]);


  // 從歷史紀錄還原回持倉
  const handleRestore = (sold: SoldStockItem) => {
    const { removedDate, exitPrice, exitCurrency, kind, sellFee, sellTax, ...rest } = sold;
    void removedDate; void exitPrice; void exitCurrency; void kind; void sellFee; void sellTax;
    // 沿用原 id（已從持倉移除，不會碰撞），避免 Date.now() 連續還原撞號
    setStockItems(prev => [...prev, rest]);
    setSoldStocks(prev => prev.filter(s => s.id !== sold.id));
    toast(`已還原「${sold.symbol}」至持倉`, 'success');
  };

  // 永久刪除歷史紀錄(可復原)
  const handlePurge = (sold: SoldStockItem) => {
    const index = soldStocks.indexOf(sold);
    setSoldStocks(prev => prev.filter(s => s !== sold));
    undoToast(`已刪除「${sold.symbol}」歷史紀錄`, () => {
      setSoldStocks(prev => (prev.includes(sold) ? prev : [...prev.slice(0, index), sold, ...prev.slice(index)]));
    });
  };

  const handleUpdate = useCallback((id: string, updatedItem: Partial<StockItem>) => {
    setStockItems(prev => prev.map(item => item.id === id ? { ...item, ...updatedItem } : item));
  }, [setStockItems]);

  const allPlatforms = Array.from(new Set(stockItems.map(i => i.platform?.trim() || '未分類')));

  const sortValue = (item: StockItem): number => {
    const quote = stockQuotes[item.symbol];
    const { costTWD, valueTWD } = positionTWD(item, quote, usdToTwd);
    switch (sortKey) {
      case 'value': return valueTWD;
      case 'profit': return valueTWD - costTWD;
      case 'return': return costTWD > 0 ? (valueTWD - costTWD) / costTWD : 0;
      case 'change': return quote?.changePercent ?? 0;
      default: return 0;
    }
  };

  const visibleItems = stockItems
    .filter(i => marketFilter === 'all' || (marketFilter === '台股') === (getMarket(i.symbol) === '台股'))
    .filter(i => platformFilter === 'all' || (i.platform?.trim() || '未分類') === platformFilter);
  if (sortKey !== 'default') {
    visibleItems.sort((a, b) => sortDir === 'desc' ? sortValue(b) - sortValue(a) : sortValue(a) - sortValue(b));
  }

  const platformGroups = new Map<string, typeof stockItems>();
  for (const item of visibleItems) {
    const key = item.platform?.trim() || '未分類';
    if (!platformGroups.has(key)) platformGroups.set(key, []);
    platformGroups.get(key)!.push(item);
  }

  return (
    <>
      <PlatformDatalist />
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">投資追蹤 (Stocks & Crypto)</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-sm text-gray-500">即時同步市場報價與損益計算</p>
            {lastUpdated && (
              <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded flex items-center gap-1">
                最後更新: {lastUpdated}
                <button aria-label="重新整理報價" title="重新整理報價"
                  onClick={handleRefresh}
                  className={`hover:text-indigo-600 transition-all ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`}
                  disabled={isRefreshing}
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                </button>
              </span>
            )}
            {heldTW && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${marketStatus.tw ? 'bg-rose-50 text-rose-600' : 'bg-gray-100 text-gray-400'}`}>
                台股{marketStatus.tw ? '盤中' : '已收盤'}
              </span>
            )}
            {heldUS && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded ${marketStatus.us ? 'bg-rose-50 text-rose-600' : 'bg-gray-100 text-gray-400'}`}>
                美股{marketStatus.us ? '盤中' : '已收盤'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-1">{QUOTE_SOURCE_NOTICE}</p>
        </div>
        <button
          onClick={() => setIsAdding(!isAdding)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          新增追蹤標的
        </button>
      </div>

      <PageIntro
        id="stocks"
        title="這頁可以幫你做什麼？"
        points={[
          <>輸入股票代號（台股如 <code>2330.TW</code>、美股如 <code>AAPL</code>）、股數與平均成本，會自動抓即時股價算出損益。</>,
          <>持股市值會自動加總到首頁「投資」類別，美股依設定的匯率換算成台幣。</>,
          <>可記錄加碼、部分賣出、股利，在「績效分析」分頁看 <Term k="含息報酬" /> 與 <Term k="集中度" />，「股利」分頁看配息日曆、健保補充保費與股利所得稅試算。</>,
          <>有做 <Term k="質押" /> 的話，填入擔保股數，系統會幫你盯 <Term k="維持率" />。</>,
        ]}
        tip="按右上角「新增追蹤標的」加入第一檔股票，台股代號記得加上 .TW（例如 0050.TW）。"
      />

      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl w-fit mb-6">
        {(['holdings', 'performance', 'dividends', 'history'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab === 'holdings' ? '持倉' : tab === 'performance' ? '績效分析' : tab === 'dividends' ? '股利' : `歷史持有${soldStocks.length > 0 ? ` (${soldStocks.length})` : ''}`}
          </button>
        ))}
      </div>

      {activeTab === 'holdings' && (<>
        <PriceAlertBanner alertHits={alertHits} stockQuotes={stockQuotes} />

        <StocksSummaryCards
          totalValueTWD={totalValueTWD} todayChangeTWD={todayChangeTWD}
          totalProfitTWD={totalProfitTWD} profitPercent={profitPercent}
          totalDividendsTWD={totalDividendsTWD} totalReturnTWD={totalReturnTWD}
          totalReturnPct={totalReturnPct} sellCostsTWD={sellCostsTWD}
        />

        <ErrorBoundary>
          <MarketOverview marketQuotes={marketQuotes} stockItems={stockItems} usdToTwd={usdToTwd} />
        </ErrorBoundary>

        <div className="bg-white rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap justify-between items-center gap-3">
            <h3 className="font-bold text-gray-900">
              投資標的清單
              {visibleItems.length !== stockItems.length && (
                <span className="ml-2 text-xs font-normal text-gray-400">顯示 {visibleItems.length} / {stockItems.length}</span>
              )}
            </h3>
            {stockItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select aria-label="篩選市場" value={marketFilter} onChange={e => setMarketFilter(e.target.value as typeof marketFilter)} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                  <option value="all">全部市場</option>
                  <option value="台股">台股</option>
                  <option value="海外">海外（美股等）</option>
                </select>
                {allPlatforms.length > 1 && (
                  <select aria-label="篩選證券戶" value={platformFilter} onChange={e => setPlatformFilter(e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                    <option value="all">全部證券戶</option>
                    {allPlatforms.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                )}
                <span className="flex items-center gap-1 text-gray-400"><ArrowUpDown className="w-3.5 h-3.5" /></span>
                <select aria-label="排序方式" value={sortKey} onChange={e => setSortKey(e.target.value as typeof sortKey)} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                  <option value="default">預設順序</option>
                  <option value="value">市值</option>
                  <option value="profit">損益金額</option>
                  <option value="return">報酬率</option>
                  <option value="change">今日漲跌</option>
                </select>
                {sortKey !== 'default' && (
                  <button onClick={() => setSortDir(d => d === 'desc' ? 'asc' : 'desc')} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600 hover:text-indigo-600">
                    {sortDir === 'desc' ? '高 → 低' : '低 → 高'}
                  </button>
                )}
              </div>
            )}
          </div>

          {isAdding && <AddStockForm onAdd={handleAdd} onCancel={() => setIsAdding(false)} />}


          <div>
            {stockItems.length === 0 && !isAdding && (
              <div className="p-8 text-center text-gray-500 text-sm">目前沒有追蹤任何標的</div>
            )}
            {stockItems.length > 0 && visibleItems.length === 0 && !quotesLoading && (
              <div className="p-8 text-center text-gray-500 text-sm">沒有符合篩選條件的標的</div>
            )}
            {quotesLoading && (
              <div className="divide-y divide-gray-50">
                {stockItems.map(item => (
                  <div key={item.id} className="flex items-center gap-4 px-6 py-4 animate-pulse">
                    <div className="w-12 h-12 rounded-xl bg-gray-200 flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 bg-gray-200 rounded w-24" />
                      <div className="h-3 bg-gray-100 rounded w-16" />
                    </div>
                    <div className="space-y-2 text-right">
                      <div className="h-4 bg-gray-200 rounded w-20 ml-auto" />
                      <div className="h-3 bg-gray-100 rounded w-14 ml-auto" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!quotesLoading && Array.from(platformGroups.entries()).map(([platform, items], groupIdx) => {
              let gValueTWD = 0, gCostTWD = 0;
              for (const item of items) {
                const { costTWD, valueTWD } = positionTWD(item, stockQuotes[item.symbol], usdToTwd);
                gValueTWD += valueTWD;
                gCostTWD += costTWD;
              }
              const gProfit = gValueTWD - gCostTWD;
              const gProfitPct = gCostTWD > 0 ? (gProfit / gCostTWD) * 100 : 0;
              const color = PLATFORM_COLORS[groupIdx % PLATFORM_COLORS.length];

              return (
                <div key={platform} className={groupIdx > 0 ? 'mt-4' : ''}>
                  <div className={`flex items-center justify-between px-6 py-2.5 ${color.bg} border-y ${color.border}`}>
                    <div className="flex items-center gap-2.5">
                      <span className={`w-1 h-4 rounded-full ${color.bar} inline-block`} />
                      <span className={`text-xs font-semibold ${color.text} tracking-wide`}>{platform}</span>
                    </div>
                    <div className="flex items-center gap-6 text-xs tabular-nums">
                      <span className="text-gray-500">市值 <span className="font-semibold text-gray-700">{f.num(gValueTWD)}</span></span>
                      <span className="text-gray-500">成本 <span className="font-semibold text-gray-700">{f.num(gCostTWD)}</span></span>
                      <span className={`font-semibold ${gProfit >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {f.signed(gProfit)}
                        <span className="ml-1 font-medium opacity-75">({gProfit >= 0 ? '+' : ''}{gProfitPct.toFixed(1)}%)</span>
                      </span>
                    </div>
                  </div>
                  {items.map(item => (
                    <StockRow
                      key={item.id}
                      item={item}
                      quote={stockQuotes[item.symbol]}
                      usdToTwd={usdToTwd}
                      totalPortfolioTWD={totalValueTWD}
                      enablePledgeTracking={enablePledgeTracking}
                      dividendTWD={dividendByItem.get(item.id) ?? 0}
                      alertHit={checkPriceAlert(item, stockQuotes[item.symbol])}
                      onUpdate={handleUpdate}
                      onDelete={handleDelete}
                      onSell={handleSell}
                      onBuy={handleBuy}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {!quotesLoading && (
          <ErrorBoundary>
            <BrokerageSummary stockItems={stockItems} stockQuotes={stockQuotes} usdToTwd={usdToTwd} dividendByItem={dividendByItem} />
          </ErrorBoundary>
        )}

        <ErrorBoundary>
          <PortfolioTrendChart stockItems={stockItems} usdToTwd={usdToTwd} />
        </ErrorBoundary>
        <ErrorBoundary><StockSectorChart /></ErrorBoundary>
        <ErrorBoundary><PortfolioRebalance /></ErrorBoundary>
      </>)}

      {activeTab === 'performance' && (
        <div className="space-y-6">
          <ErrorBoundary><StocksPerformanceTab /></ErrorBoundary>
        </div>
      )}

      {activeTab === 'dividends' && (
        <ErrorBoundary><StocksDividendTab /></ErrorBoundary>
      )}

      {activeTab === 'history' && (
        <ErrorBoundary>
          <SoldStocksTable soldStocks={soldStocks} onRestore={handleRestore} onPurge={handlePurge} />
        </ErrorBoundary>
      )}
    </>
  );
}
