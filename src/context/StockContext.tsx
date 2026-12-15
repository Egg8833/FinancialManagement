"use client";

import { createContext, useContext, ReactNode, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import { buildDemoDataset } from '../lib/demoData';
import { useRepositories } from './RepositoryContext';
import { useAppStateContext } from './AppStateContext';
import type { StockItem, StockQuote, DividendRecord, SoldStockItem } from '../types';
import { anyHeldMarketOpen, marketOpenStatus } from '../lib/stockCalc';
import { MARKET_SYMBOLS } from '../lib/marketIndex';
import { fetchQuotes } from '../lib/apiClient';
import { cacheCloudPart, getCachedPart } from '../lib/cloudCache';
import { pickQuotes } from '../lib/quoteMerge';

/** 本機快取的上次報價 */
type CachedQuotes = { stock: Record<string, StockQuote>; market: Record<string, StockQuote> };

interface StockContextType {
  stockItems: StockItem[];
  setStockItems: (items: StockItem[] | ((prev: StockItem[]) => StockItem[])) => void;
  soldStocks: SoldStockItem[];
  setSoldStocks: (items: SoldStockItem[] | ((prev: SoldStockItem[]) => SoldStockItem[])) => void;
  dividendRecords: DividendRecord[];
  setDividendRecords: (records: DividendRecord[] | ((prev: DividendRecord[]) => DividendRecord[])) => void;
  stockQuotes: Record<string, StockQuote>;
  /** 大盤指數報價(代號見 MARKET_INDICES),與持股報價一起刷新 */
  marketQuotes: Record<string, StockQuote>;
  lastUpdated: string;
  quoteError: boolean;
  refreshQuotes: () => Promise<void>;
  clearStockData: () => void;
}

const StockContext = createContext<StockContextType | undefined>(undefined);

export function useStockContext() {
  const context = useContext(StockContext);
  if (!context) throw new Error('useStockContext must be used within a StockProvider');
  return context;
}

// 訪客首次進站的範例持股；登入帳號預設為空（不把範例持股算進真實帳號的資產）
const initialStockData: StockItem[] = buildDemoDataset().stocks;
const EMPTY_STOCKS: StockItem[] = [];

/** 兩份報價的代號與各欄位是否完全相同 */
export function sameQuotes(a: Record<string, StockQuote>, b: Record<string, StockQuote>): boolean {
  const ak = Object.keys(a);
  if (ak.length !== Object.keys(b).length) return false;
  return ak.every(k => {
    const x = a[k], y = b[k];
    return !!y && x.price === y.price && x.changePercent === y.changePercent && x.change === y.change
      && x.currency === y.currency && x.shortName === y.shortName && x.isFund === y.isFund;
  });
}

export function StockProvider({ children }: { children: ReactNode }) {
  const [stockItems, setStockItems] = useSyncedState<StockItem[]>('stockItems', initialStockData, 'app-stocks-v1', EMPTY_STOCKS);
  const [soldStocks, setSoldStocks] = useSyncedState<SoldStockItem[]>('soldStocks', [], 'app-sold-stocks-v1');
  const [dividendRecords, setDividendRecords] = useSyncedState<DividendRecord[]>('dividendRecords', [], 'app-dividends-v1');
  // 先顯示上次的報價(登入使用者的本機快取),第一次查價回來再更新
  const [stockQuotes, setStockQuotes] = useState<Record<string, StockQuote>>(() => getCachedPart<CachedQuotes>('quotes')?.stock ?? {});
  const [marketQuotes, setMarketQuotes] = useState<Record<string, StockQuote>>(() => getCachedPart<CachedQuotes>('quotes')?.market ?? {});
  const [lastUpdated, setLastUpdated] = useState('');
  const [quoteError, setQuoteError] = useState(false);

  const refreshRef = useRef<() => Promise<void>>(undefined);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 雲端資料載入完成前，stockItems 可能仍是示範持股；避免為示範代號打報價 API
  // 訪客模式下登入狀態確認中也算載入中:此時是範例持股,不該為它們打報價 API。
  // 雲端模式有本機快取時,持股就是上次的真實持股,可以直接查價。
  const { mode, sessionStatus } = useRepositories();
  const appState = useAppStateContext();
  const cloudStateLoading = mode === 'cloud' ? !(appState.ready || appState.cached) : sessionStatus === 'loading';

  const symbolsRef = useRef<string[]>([]);
  symbolsRef.current = stockItems.map(i => i.symbol);

  // 讀 symbolsRef 取最新持股,讓 refreshQuotes 保持穩定參考(不因持股變動而讓 context 換新)
  // 大盤指數一起查(同一次請求),沒有持股時也會查
  const latestQuotes = useRef({ stock: stockQuotes, market: marketQuotes });
  latestQuotes.current = { stock: stockQuotes, market: marketQuotes };
  const requestSeq = useRef({ sent: 0, applied: 0 });
  const refreshQuotes = useCallback(async () => {
    const symbols = Array.from(new Set([...symbolsRef.current, ...MARKET_SYMBOLS]));
    const seq = ++requestSeq.current.sent;
    try {
      const { _stale, ...all } = await fetchQuotes<Record<string, StockQuote> & { _stale?: boolean }>(symbols);
      // 較晚送出的請求已經先回來:這份是舊價格,不採用
      if (seq < requestSeq.current.applied) return;
      requestSeq.current.applied = seq;
      // 以「現在」的持股為準(等待期間可能增減);回應缺少的沿用上次報價,避免市值跳回成本
      const quotes = pickQuotes(symbolsRef.current, all, latestQuotes.current.stock);
      const market = pickQuotes(MARKET_SYMBOLS, all, latestQuotes.current.market);
      // 價格都沒變(例如收盤後)就沿用原物件,避免整站跟著重新計算與渲染
      setStockQuotes(prev => (sameQuotes(prev, quotes) ? prev : quotes));
      setMarketQuotes(prev => (sameQuotes(prev, market) ? prev : market));
      cacheCloudPart('quotes', { stock: quotes, market } satisfies CachedQuotes); // 只有登入使用者才會落地
      setLastUpdated(new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }));
      setQuoteError(!!_stale);
    } catch {
      setQuoteError(true);
    }
  }, []);

  refreshRef.current = refreshQuotes;

  useEffect(() => {
    if (cloudStateLoading) return;

    // 持有標的的市場(或台股大盤)開盤中每 60 秒刷新，收盤後放慢到 10 分鐘（匯率、盤後價仍會更新）
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    // 每次 start 產生新的 generation；stop 後舊排程在 await 結束時不會再續排，避免同時跑兩條
    let generation = 0;

    const scheduleNext = (gen: number) => {
      const delay = (anyHeldMarketOpen(symbolsRef.current) || marketOpenStatus().tw) ? 60_000 : 600_000;
      timeoutId = setTimeout(async () => {
        await refreshRef.current?.();
        if (gen === generation) scheduleNext(gen);
      }, delay);
    };

    const startPolling = () => {
      if (timeoutId) return;
      scheduleNext(++generation);
    };

    const stopPolling = () => {
      generation++;
      if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshRef.current?.();
        startPolling();
      } else {
        stopPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (document.visibilityState === 'visible') startPolling();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopPolling();
    };
  }, [cloudStateLoading]);

  // 只在持股代號增減時重新查價;改股數、備註、到價提醒等不需要重新查
  const symbolKey = useMemo(() => [...new Set(stockItems.map(i => i.symbol))].sort().join(','), [stockItems]);
  // 第一次查價不等待;之後持股連續變動(例如匯入)才合併成一次
  const quotedOnceRef = useRef(false);
  useEffect(() => {
    if (cloudStateLoading) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => refreshRef.current?.(), quotedOnceRef.current ? 150 : 0);
    quotedOnceRef.current = true;
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [symbolKey, cloudStateLoading]);

  const clearStockData = useCallback(() => {
    setStockItems([]);
    setSoldStocks([]);
    setDividendRecords([]);
    setStockQuotes({});
    setLastUpdated('');
    setQuoteError(false);
  }, [setStockItems, setSoldStocks, setDividendRecords]);

  const value = useMemo(() => ({
    stockItems, setStockItems,
    soldStocks, setSoldStocks,
    dividendRecords, setDividendRecords,
    stockQuotes, marketQuotes, lastUpdated, quoteError,
    refreshQuotes, clearStockData,
  }), [stockItems, setStockItems, soldStocks, setSoldStocks, dividendRecords, setDividendRecords,
      stockQuotes, marketQuotes, lastUpdated, quoteError, refreshQuotes, clearStockData]);

  return (
    <StockContext.Provider value={value}>
      {children}
    </StockContext.Provider>
  );
}
