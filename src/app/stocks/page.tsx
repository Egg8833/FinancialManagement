"use client";

import { useState } from 'react';
import { TrendingUp, Activity, Plus, RotateCcw, BellRing, ArrowUpDown } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import type { StockItem } from '../../types';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import dynamic from 'next/dynamic';
import { useNameLookup } from '../../hooks/useNameLookup';
import { MarketSelector } from '../../components/stocks/MarketSelector';
import { StockRow } from '../../components/stocks/StockRow';
import { type Market, toSymbol, getMarket, LOT_SIZE } from '../../lib/stockUtils';
import {
  positionTWD, estimateSell, cashDividendsBySymbolTWD, allocateDividends, checkPriceAlert,
  marketOpenStatus, splitForSell, realizedProfit, applyBuy, isUSDPosition, formatQty,
  type SellInput, type BuyInput,
} from '../../lib/stockCalc';
import type { SoldStockItem } from '../../types';
import { ChartSkeleton } from '../../components/ui/Skeleton';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { SoldStocksTable } from '../../components/stocks/SoldStocksTable';
import { PlatformDatalist, PLATFORM_DATALIST_ID } from '../../components/stocks/PlatformDatalist';
import { QUOTE_SOURCE_NOTICE } from '../../lib/siteInfo';
import { PageIntro } from '../../components/ui/PageIntro';
import { Term } from '../../components/ui/Term';

const StocksPerformanceTab = dynamic(
  () => import('../../components/StocksPerformanceTab').then(m => ({ default: m.StocksPerformanceTab })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
const DividendCalendar = dynamic(
  () => import('../../components/DividendCalendar').then(m => ({ default: m.DividendCalendar })),
  { loading: () => <ChartSkeleton height="h-64" />, ssr: false }
);
const DividendSchedule = dynamic(
  () => import('../../components/DividendSchedule').then(m => ({ default: m.DividendSchedule })),
  { loading: () => <ChartSkeleton height="h-64" />, ssr: false }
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
const StockSectorChart = dynamic(
  () => import('../../components/StockSectorChart').then(m => ({ default: m.StockSectorChart })),
  { loading: () => <ChartSkeleton height="h-40" />, ssr: false }
);

const SYMBOL_PLACEHOLDER: Record<Market, string> = {
  '台股': '如: 0050, 2330',
  '美股': '如: AAPL, TSLA',
  '其他': '如: BTC-USD',
};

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
  const { stockItems, setStockItems, stockQuotes, refreshQuotes, lastUpdated, dividendRecords } = useStockContext();
  const { soldStocks, setSoldStocks } = useStockContext();
  const { toast } = useToast();
  const [deleteTarget, setDeleteTarget] = useState<{ label: string; action: () => void } | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'holdings' | 'performance' | 'history'>('holdings');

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

  const [newMarket, setNewMarket] = useState<Market>('台股');
  const [newSymbolRaw, setNewSymbolRaw] = useState('');
  const [newPlatform, setNewPlatform] = useState('');
  const [newShares, setNewShares] = useState('');
  // 台股預設以「張」輸入（零股可切換為「股」）；儲存時一律換算成股數
  const [newShareUnit, setNewShareUnit] = useState<'張' | '股'>('張');
  const newUnitIsLot = newMarket === '台股' && newShareUnit === '張';
  const newSharesCount = Math.round((Number(newShares) || 0) * (newUnitIsLot ? LOT_SIZE : 1));
  const [newAvgCost, setNewAvgCost] = useState('');
  const [newPurchaseDate, setNewPurchaseDate] = useState('');

  const newSymbolFull = toSymbol(newSymbolRaw, newMarket);
  const newNamePreview = useNameLookup(newSymbolRaw ? newSymbolFull : '');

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

  const handleAdd = () => {
    if (!newSymbolRaw.trim() || !newShares || !newAvgCost) return;
    const newItem: StockItem = {
      id: Date.now().toString(),
      symbol: newSymbolFull,
      platform: newPlatform.trim(),
      shares: newSharesCount,
      avgCost: Number(newAvgCost) || 0,
      purchaseDate: newPurchaseDate || undefined,
    };
    setStockItems(prev => [...prev, newItem]);
    setNewSymbolRaw(''); setNewPlatform(''); setNewShares(''); setNewAvgCost(''); setNewPurchaseDate('');
    setIsAdding(false);
  };

  const handleDelete = (id: string, symbol: string) => {
    setDeleteTarget({
      label: symbol,
      action: () => {
        const item = stockItems.find(i => i.id === id);
        if (item) {
          const quote = stockQuotes[item.symbol];
          const sold: SoldStockItem = {
            ...item,
            removedDate: new Date().toISOString(),
            exitPrice: quote?.price,
            exitCurrency: quote?.currency,
          };
          setSoldStocks(prev => [sold, ...prev]);
        }
        setStockItems(prev => prev.filter(i => i.id !== id));
        toast(`已將「${symbol}」移至歷史持有`, 'info');
      }
    });
  };

  // 賣出（可部分）：成本依股數比例分攤，賣出部分寫入歷史持有並記錄稅費
  const handleSell = (id: string, sell: SellInput) => {
    const item = stockItems.find(i => i.id === id);
    if (!item || sell.shares <= 0) return;
    const { soldCost, remaining } = splitForSell(item, sell.shares);
    const soldShares = Math.min(sell.shares, item.shares);
    const quote = stockQuotes[item.symbol];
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
    toast(`已賣出 ${item.symbol} ${formatQty(soldShares, getMarket(item.symbol))}，已實現 ${pnl >= 0 ? '+' : ''}${Math.round(pnl).toLocaleString()}`, 'success');
  };

  const handleBuy = (id: string, buy: BuyInput) => {
    setStockItems(prev => prev.map(i => i.id === id ? applyBuy(i, buy, () => crypto.randomUUID()) : i));
    toast('已加碼並更新均價', 'success');
  };

  // 從歷史紀錄還原回持倉
  const handleRestore = (sold: SoldStockItem) => {
    const { removedDate, exitPrice, exitCurrency, kind, sellFee, sellTax, ...rest } = sold;
    void removedDate; void exitPrice; void exitCurrency; void kind; void sellFee; void sellTax;
    // 沿用原 id（已從持倉移除，不會碰撞），避免 Date.now() 連續還原撞號
    setStockItems(prev => [...prev, rest]);
    setSoldStocks(prev => prev.filter(s => s.id !== sold.id));
    toast(`已還原「${sold.symbol}」至持倉`, 'success');
  };

  // 永久刪除歷史紀錄
  const handlePurge = (sold: SoldStockItem) => {
    setDeleteTarget({
      label: `${sold.symbol}（歷史紀錄）`,
      action: () => { setSoldStocks(prev => prev.filter(s => s.id !== sold.id)); toast(`已永久刪除「${sold.symbol}」歷史紀錄`, 'info'); }
    });
  };

  const handleUpdate = (id: string, updatedItem: Partial<StockItem>) => {
    setStockItems(prev => prev.map(item => item.id === id ? { ...item, ...updatedItem } : item));
  };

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
                <button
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
          <>可記錄加碼、部分賣出、股利，並在「績效分析」分頁看 <Term k="含息報酬" />、產業分佈與 <Term k="集中度" />。</>,
          <>有做 <Term k="質押" /> 的話，填入擔保股數，系統會幫你盯 <Term k="維持率" />。</>,
        ]}
        tip="按右上角「新增追蹤標的」加入第一檔股票，台股代號記得加上 .TW（例如 0050.TW）。"
      />

      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl w-fit mb-6">
        {(['holdings', 'performance', 'history'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab === 'holdings' ? '持倉' : tab === 'performance' ? '績效分析' : `歷史持有${soldStocks.length > 0 ? ` (${soldStocks.length})` : ''}`}
          </button>
        ))}
      </div>

      {activeTab === 'holdings' && (<>
        {alertHits.length > 0 && (
          <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-6">
            <BellRing className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-bold text-amber-800">到價提醒</p>
              <ul className="text-xs text-amber-700 mt-1 space-y-0.5">
                {alertHits.map(({ item, hit }) => {
                  const q = stockQuotes[item.symbol];
                  return (
                    <li key={item.id}>
                      {item.symbol}{item.platform ? `（${item.platform}）` : ''} 現價 {q?.price.toLocaleString()}，
                      {hit === 'above' ? `已達目標價 ${item.alertAbove}` : `已跌破停損價 ${item.alertBelow}`}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-2xl p-6 shadow-lg text-white">
            <div className="flex items-center gap-2 mb-2 opacity-80">
              <Activity className="w-5 h-5" />
              <span className="font-medium">股票總市值 (TWD)</span>
            </div>
            <h2 className="text-4xl font-bold">{Math.round(totalValueTWD).toLocaleString('en-US')}</h2>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 mb-2">
              <TrendingUp className={`w-5 h-5 ${todayChangeTWD >= 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
              <span className="font-medium">今日整體損益</span>
            </div>
            <h2 className={`text-3xl font-bold ${todayChangeTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {todayChangeTWD >= 0 ? '+' : ''}{Math.round(todayChangeTWD).toLocaleString('en-US')}
            </h2>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100">
            <div className="flex items-center gap-2 text-gray-500 mb-2">
              <TrendingUp className={`w-5 h-5 ${totalProfitTWD >= 0 ? 'text-rose-500' : 'text-emerald-500'}`} />
              <span className="font-medium">累計總損益 (TWD)</span>
            </div>
            <h2 className={`text-3xl font-bold ${totalProfitTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {totalProfitTWD >= 0 ? '+' : ''}{Math.round(totalProfitTWD).toLocaleString('en-US')}
            </h2>
            <p className={`text-sm font-medium mt-1 ${totalProfitTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {totalProfitTWD >= 0 ? '+' : ''}{profitPercent.toFixed(2)}%
            </p>
            <div className="mt-3 pt-3 border-t border-gray-100 space-y-1 text-xs text-gray-500 tabular-nums">
              {totalDividendsTWD > 0 && (
                <p className="flex justify-between">
                  <span>含息總報酬（股利 {Math.round(totalDividendsTWD).toLocaleString('en-US')}）</span>
                  <span className={`font-semibold ${totalReturnTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {totalReturnTWD >= 0 ? '+' : ''}{Math.round(totalReturnTWD).toLocaleString('en-US')}（{totalReturnPct >= 0 ? '+' : ''}{totalReturnPct.toFixed(2)}%）
                  </span>
                </p>
              )}
              <p className="flex justify-between" title="手續費 0.1425%（未折扣）＋證交稅（個股 0.3%、ETF 0.1%）；美股以 0 計">
                <span>若全部賣出（扣稅費 {Math.round(sellCostsTWD).toLocaleString('en-US')}）</span>
                <span className={`font-semibold ${totalProfitTWD - sellCostsTWD >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {totalProfitTWD - sellCostsTWD >= 0 ? '+' : ''}{Math.round(totalProfitTWD - sellCostsTWD).toLocaleString('en-US')}
                </span>
              </p>
            </div>
          </div>
        </div>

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
                <select value={marketFilter} onChange={e => setMarketFilter(e.target.value as typeof marketFilter)} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                  <option value="all">全部市場</option>
                  <option value="台股">台股</option>
                  <option value="海外">海外（美股等）</option>
                </select>
                {allPlatforms.length > 1 && (
                  <select value={platformFilter} onChange={e => setPlatformFilter(e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
                    <option value="all">全部證券戶</option>
                    {allPlatforms.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                )}
                <span className="flex items-center gap-1 text-gray-400"><ArrowUpDown className="w-3.5 h-3.5" /></span>
                <select value={sortKey} onChange={e => setSortKey(e.target.value as typeof sortKey)} className="border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600">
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

          {isAdding && (
            <div className="p-6 bg-indigo-50/50 border-b border-gray-100">
              <h4 className="text-sm font-bold text-indigo-800 mb-3">新增標的</h4>
              <div className="mb-4">
                <label className="block text-xs text-gray-500 mb-1.5">市場</label>
                <MarketSelector value={newMarket} onChange={setNewMarket} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">代號</label>
                  <input
                    type="text"
                    placeholder={SYMBOL_PLACEHOLDER[newMarket]}
                    value={newSymbolRaw}
                    onChange={e => setNewSymbolRaw(e.target.value)}
                    className="w-full border rounded p-2 text-sm"
                  />
                  {newSymbolRaw && (
                    <p className="text-[10px] mt-1 text-indigo-500 font-medium">
                      {newSymbolFull}{newNamePreview ? ` · ${newNamePreview}` : ''}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">平台</label>
                  <input type="text" list={PLATFORM_DATALIST_ID} placeholder="如: 元大、永豐、複委託（可點選帶入）" value={newPlatform} onChange={e => setNewPlatform(e.target.value)} className="w-full border rounded p-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    {newMarket === '台股' ? `持有數量（${newShareUnit}）` : '股數'}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step={newUnitIsLot ? 1 : 'any'}
                      placeholder={newUnitIsLot ? '如: 2' : '如: 2000'}
                      value={newShares}
                      onChange={e => setNewShares(e.target.value)}
                      className={`w-full border rounded p-2 text-sm ${newMarket === '台股' ? 'pr-10' : ''}`}
                    />
                    {newMarket === '台股' && (
                      <button
                        type="button"
                        onClick={() => setNewShareUnit(u => (u === '張' ? '股' : '張'))}
                        title={newShareUnit === '張' ? '切換為「股」（零股）' : '切換為「張」'}
                        className="absolute right-1 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-semibold rounded bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
                      >
                        {newShareUnit}
                      </button>
                    )}
                  </div>
                  {newMarket === '台股' && newSharesCount > 0 && (
                    <p className="text-[10px] mt-1 text-gray-400 tabular-nums">
                      = {newSharesCount.toLocaleString()} 股{newUnitIsLot ? '' : `（${(newSharesCount / LOT_SIZE).toLocaleString()} 張）`}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">總成本（全部買入金額）</label>
                  <input type="number" placeholder="如: 600000" value={newAvgCost} onChange={e => setNewAvgCost(e.target.value)} className="w-full border rounded p-2 text-sm" />
                  {newSharesCount > 0 && Number(newAvgCost) > 0 && (
                    <p className={`text-[10px] mt-1 tabular-nums ${Number(newAvgCost) / newSharesCount < 1 ? 'text-amber-600 font-medium' : 'text-gray-400'}`}>
                      平均每股 {(Number(newAvgCost) / newSharesCount).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      {Number(newAvgCost) / newSharesCount < 1 && '・看起來像填成每股價格了？這裡要填全部買入金額（股價 × 股數）'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">購買日期</label>
                  <input type="date" value={newPurchaseDate} onChange={e => setNewPurchaseDate(e.target.value)} className="w-full border rounded p-2 text-sm" />
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button onClick={handleAdd} className="px-4 py-2 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700">確認新增</button>
                <button onClick={() => { setIsAdding(false); setNewSymbolRaw(''); }} className="px-4 py-2 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300">取消</button>
              </div>
            </div>
          )}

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
                      <span className="text-gray-500">市值 <span className="font-semibold text-gray-700">{Math.round(gValueTWD).toLocaleString()}</span></span>
                      <span className="text-gray-500">成本 <span className="font-semibold text-gray-700">{Math.round(gCostTWD).toLocaleString()}</span></span>
                      <span className={`font-semibold ${gProfit >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {gProfit >= 0 ? '+' : ''}{Math.round(gProfit).toLocaleString()}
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
                      onUpdate={data => handleUpdate(item.id, data)}
                      onDelete={() => handleDelete(item.id, item.symbol)}
                      onSell={sell => handleSell(item.id, sell)}
                      onBuy={buy => handleBuy(item.id, buy)}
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
          <ErrorBoundary><DividendCalendar /></ErrorBoundary>
          <ErrorBoundary><DividendSchedule /></ErrorBoundary>
          <ErrorBoundary><PortfolioRebalance /></ErrorBoundary>
        </div>
      )}

      {activeTab === 'history' && (
        <ErrorBoundary>
          <SoldStocksTable soldStocks={soldStocks} onRestore={handleRestore} onPurge={handlePurge} />
        </ErrorBoundary>
      )}

      {deleteTarget && (
        <ConfirmDialog
          message={`確定要刪除「${deleteTarget.label}」嗎？`}
          onConfirm={() => { deleteTarget.action(); setDeleteTarget(null); }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
