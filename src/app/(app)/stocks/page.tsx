"use client";

import { useState, useEffect } from 'react';
import { Plus, RotateCcw, ArrowUpDown } from 'lucide-react';
import { useSettingsContext } from '../../../context/SettingsContext';
import { useStockContext } from '../../../context/StockContext';
import type { StockItem } from '../../../types';
import dynamic from 'next/dynamic';
import { StockRow } from '../../../components/stocks/StockRow';
import { AddStockForm } from '../../../components/stocks/AddStockForm';
import { PriceAlertBanner } from '../../../components/stocks/PriceAlertBanner';
import { StocksSummaryCards } from '../../../components/stocks/StocksSummaryCards';
import { getMarket } from '../../../lib/stockUtils';
import { positionTWD, checkPriceAlert, marketOpenStatus } from '../../../lib/stockCalc';
import { filterSortHoldings, groupByPlatform, platformOf, portfolioTotals, type HoldingView } from '../../../lib/stockPortfolio';
import { ChartSkeleton } from '../../../components/ui/Skeleton';
import { StocksDividendTab } from '../../../components/stocks/StocksDividendTab';
import { ErrorBoundary } from '../../../components/ErrorBoundary';
import { SoldStocksTable } from '../../../components/stocks/SoldStocksTable';
import { PlatformDatalist } from '../../../components/stocks/PlatformDatalist';
import { QUOTE_SOURCE_NOTICE } from '../../../lib/siteInfo';
import { PageIntro } from '../../../components/ui/PageIntro';
import { GuideReturnBanner } from '../../../components/dashboard/GuideReturnBanner';
import { isDemoId } from '../../../lib/demoData';
import { Term } from '../../../components/ui/Term';
import { useToast } from '../../../context/ToastContext';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { useDividendSync } from '../../../hooks/useDividendSync';
import { useStockActions } from '../../../hooks/useStockActions';
import { useQuotesPending } from '../../../hooks/useQuotesPending';
import { QuoteStatusNotice } from '../../../components/QuoteStatusNotice';

const StocksPerformanceTab = dynamic(
  () => import('../../../components/StocksPerformanceTab').then(m => ({ default: m.StocksPerformanceTab })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
const PortfolioRebalance = dynamic(
  () => import('../../../components/PortfolioRebalance').then(m => ({ default: m.PortfolioRebalance })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
const PortfolioTrendChart = dynamic(
  () => import('../../../components/stocks/PortfolioTrendChart').then(m => ({ default: m.PortfolioTrendChart })),
  { loading: () => <ChartSkeleton height="h-40" />, ssr: false }
);
const BrokerageSummary = dynamic(
  () => import('../../../components/stocks/BrokerageSummary').then(m => ({ default: m.BrokerageSummary })),
  { loading: () => <ChartSkeleton height="h-40" />, ssr: false }
);
const MarketOverview = dynamic(
  () => import('../../../components/stocks/MarketOverview').then(m => ({ default: m.MarketOverview })),
  { loading: () => <ChartSkeleton height="h-28" />, ssr: false }
);
const StockSectorChart = dynamic(
  () => import('../../../components/StockSectorChart').then(m => ({ default: m.StockSectorChart })),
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
  const { usdToTwd } = useSettingsContext();
  const f = useMoneyFormat();
  // 進股票頁就在背景同步股利,持倉的已收股利、含息報酬不必先開「績效」分頁
  useDividendSync({ auto: true });
  const { stockItems, stockQuotes, refreshQuotes, lastUpdated, dividendRecords, soldStocks, marketQuotes } = useStockContext();
  const actions = useStockActions();
  const { toast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'holdings' | 'performance' | 'dividends' | 'history'>('holdings');
  // 支援 /stocks#dividends 這類連結直接開啟指定分頁(例如首頁「即將配息」)
  useEffect(() => {
    const tab = window.location.hash.slice(1);
    if (tab === 'performance' || tab === 'dividends' || tab === 'history') setActiveTab(tab);
  }, []);

  // 查價失敗時不再顯示載入中(以成本計並顯示提示),否則持股列表會一直停在骨架
  const quotesLoading = useQuotesPending();

  const [view, setView] = useState<HoldingView>({ market: 'all', platform: 'all', sortKey: 'default', sortDir: 'desc' });
  const patchView = (patch: Partial<HoldingView>) => setView(v => ({ ...v, ...patch }));

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshQuotes();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleAdd = (item: StockItem, name: string) => {
    actions.add(item);
    setIsAdding(false);
    setActiveTab('holdings');
    toast(`已加入「${name}」`);
  };

  const {
    totalValueTWD, todayChangeTWD, sellCostsTWD, totalProfitTWD, profitPercent,
    dividendByItem, totalDividendsTWD, totalReturnTWD, totalReturnPct,
  } = portfolioTotals(stockItems, stockQuotes, usdToTwd, dividendRecords);

  // 到價提醒
  const alertHits = stockItems
    .map(item => ({ item, hit: checkPriceAlert(item, stockQuotes[item.symbol]) }))
    .filter((a): a is { item: StockItem; hit: 'above' | 'below' } => a.hit !== null);

  const marketStatus = marketOpenStatus();
  const heldTW = stockItems.some(i => getMarket(i.symbol) === '台股');
  const heldUS = stockItems.some(i => getMarket(i.symbol) !== '台股');

  const allPlatforms = Array.from(new Set(stockItems.map(platformOf)));
  const visibleItems = filterSortHoldings(stockItems, stockQuotes, usdToTwd, view);
  const platformGroups = groupByPlatform(visibleItems);

  return (
    <>
      <PlatformDatalist />
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">投資</h1>
          <div className="flex items-center flex-wrap gap-2 mt-1">
            <p className="text-sm text-gray-500">即時同步市場報價與損益計算</p>
            {lastUpdated && (
              <span className="text-xs text-gray-500 bg-gray-100 pl-2 rounded flex items-center">
                最後更新 {lastUpdated}
                <button aria-label="重新整理報價" title="重新整理報價"
                  onClick={handleRefresh}
                  className={`p-2 hover:text-indigo-600 transition-all ${isRefreshing ? 'animate-spin text-indigo-600' : ''}`}
                  disabled={isRefreshing}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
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
          className="flex items-center justify-center gap-2 px-4 py-2 shrink-0 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          新增股票
        </button>
      </div>

      {isAdding && <AddStockForm onAdd={handleAdd} onCancel={() => setIsAdding(false)} />}

      <QuoteStatusNotice className="mb-6" />
      <GuideReturnBanner done={stockItems.some(s => !isDemoId(s.id))} text="持股加好了，市值會自動計入首頁的「投資」類別。" />

      <PageIntro
        id="stocks"
        title="這頁可以幫你做什麼？"
        points={[
          <>輸入股票代號（台股如 <code>2330</code>、美股如 <code>AAPL</code>）、數量與買入總金額，會自動抓即時股價算出損益。</>,
          <>持股市值會自動加總到首頁「投資」類別，美股依設定的匯率換算成台幣。</>,
          <>可記錄加碼、部分賣出、股利，在「績效與配置」分頁看 <Term k="含息報酬" />、<Term k="集中度" />、板塊配置與再平衡，「股利」分頁看配息日曆、健保補充保費與股利實際到手金額。</>,
          <>有做 <Term k="質押" /> 的話，填入擔保股數，系統會幫你盯 <Term k="維持率" />。</>,
        ]}
        tip="按「新增股票」加入第一檔，台股直接輸入 0050 這樣的代號就可以。"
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
            {tab === 'holdings' ? '持倉' : tab === 'performance' ? '績效與配置' : tab === 'dividends' ? '股利' : `歷史持有${soldStocks.length > 0 ? ` (${soldStocks.length})` : ''}`}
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
              持股清單
              {visibleItems.length !== stockItems.length && (
                <span className="ml-2 text-xs font-normal text-gray-400">顯示 {visibleItems.length} / {stockItems.length}</span>
              )}
            </h3>
            {stockItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select aria-label="篩選市場" value={view.market} onChange={e => patchView({ market: e.target.value as HoldingView['market'] })} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                  <option value="all">全部市場</option>
                  <option value="台股">台股</option>
                  <option value="海外">海外（美股等）</option>
                </select>
                {allPlatforms.length > 1 && (
                  <select aria-label="篩選證券戶" value={view.platform} onChange={e => patchView({ platform: e.target.value })} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                    <option value="all">全部證券戶</option>
                    {allPlatforms.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                )}
                <span className="flex items-center gap-1 text-gray-400"><ArrowUpDown className="w-3.5 h-3.5" /></span>
                <select aria-label="排序方式" value={view.sortKey} onChange={e => patchView({ sortKey: e.target.value as HoldingView['sortKey'] })} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                  <option value="default">預設順序</option>
                  <option value="value">市值</option>
                  <option value="profit">損益金額</option>
                  <option value="return">報酬率</option>
                  <option value="change">今日漲跌</option>
                </select>
                {view.sortKey !== 'default' && (
                  <button onClick={() => patchView({ sortDir: view.sortDir === 'desc' ? 'asc' : 'desc' })} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600 hover:text-indigo-600">
                    {view.sortDir === 'desc' ? '高 → 低' : '低 → 高'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            {stockItems.length === 0 && !isAdding && (
              <div className="p-8 text-center text-gray-500 text-sm">還沒有持股。按上方「新增股票」，輸入代號、數量與買入總金額，就會自動抓股價算損益。</div>
            )}
            {stockItems.length > 0 && visibleItems.length === 0 && !quotesLoading && (
              <div className="p-8 text-center text-gray-500 text-sm">沒有符合篩選條件的持股</div>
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
                  <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 sm:px-6 py-2.5 ${color.bg} border-y ${color.border}`}>
                    <div className="flex items-center gap-2.5">
                      <span className={`w-1 h-4 rounded-full ${color.bar} inline-block`} />
                      <span className={`text-xs font-semibold ${color.text} tracking-wide`}>{platform}</span>
                    </div>
                    <div className="flex items-center flex-wrap gap-x-4 sm:gap-x-6 text-xs tabular-nums">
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
                      dividendTWD={dividendByItem.get(item.id) ?? 0}
                      alertHit={checkPriceAlert(item, stockQuotes[item.symbol])}
                      onUpdate={actions.update}
                      onDelete={actions.remove}
                      onSell={actions.sell}
                      onBuy={actions.buy}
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
      </>)}

      {activeTab === 'performance' && (
        <div className="space-y-6">
          <ErrorBoundary><StocksPerformanceTab /></ErrorBoundary>
          <ErrorBoundary><StockSectorChart /></ErrorBoundary>
          <ErrorBoundary><PortfolioRebalance /></ErrorBoundary>
        </div>
      )}

      {activeTab === 'dividends' && (
        <ErrorBoundary><StocksDividendTab /></ErrorBoundary>
      )}

      {activeTab === 'history' && (
        <ErrorBoundary>
          <SoldStocksTable soldStocks={soldStocks} onRestore={actions.restore} onPurge={actions.purge} />
        </ErrorBoundary>
      )}
    </>
  );
}
