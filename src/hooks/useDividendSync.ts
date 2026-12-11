"use client";

import { useCallback, useEffect, useState } from 'react';
import { useStockContext } from '../context/StockContext';
import { useToast } from '../context/ToastContext';
import { useRepositories } from '../context/RepositoryContext';
import { useAppStateContext } from '../context/AppStateContext';
import {
  buildAutoDividendRecords, earliestBuyDate, isUSDPosition, type DividendPosition,
} from '../lib/stockCalc';
import { apiFetch } from '../lib/apiClient';

// 每次載入頁面只自動同步一次(股票頁與績效分頁共用)
let autoSynced = false;

/**
 * 同步除息資料:每個代號查一次,依除息日當天的實際持股(含所有證券戶、已賣出部位)換算現金股利。
 * 成功查到的代號,其自動紀錄整批重算(股數變動、加碼、賣出都會反映);查詢失敗的代號保留舊紀錄。手動紀錄不動。
 *
 * auto = true:持股資料載入後在背景同步一次(不顯示成功提示),讓持倉頁的已收股利、含息報酬也是最新的。
 */
export function useDividendSync({ auto = false }: { auto?: boolean } = {}) {
  const { stockItems, soldStocks, stockQuotes, setDividendRecords } = useStockContext();
  const { toast } = useToast();
  const [isSyncing, setIsSyncing] = useState(false);

  const sync = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    const positions: DividendPosition[] = [...stockItems, ...soldStocks];
    const fromBySymbol = new Map<string, string>();
    for (const p of positions) {
      const d = earliestBuyDate(p);
      if (!d) continue;
      const cur = fromBySymbol.get(p.symbol);
      if (!cur || d < cur) fromBySymbol.set(p.symbol, d);
    }
    if (fromBySymbol.size === 0) return;

    setIsSyncing(true);
    try {
      const results = await Promise.allSettled(
        [...fromBySymbol].map(async ([symbol, from]) => {
          const data = await apiFetch<{ date: string; dividendPerShare: number }[]>('/api/dividends', { query: { symbol, from } });
          const currency: 'TWD' | 'USD' = isUSDPosition(symbol, stockQuotes[symbol]) ? 'USD' : 'TWD';
          return { symbol, records: buildAutoDividendRecords(symbol, data, positions, currency) };
        }),
      );
      const ok = results.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []));
      const failed = results.length - ok.length;
      const synced = new Set(ok.map(r => r.symbol));

      setDividendRecords(prev => [
        ...prev.filter(r => !(r.source === 'auto' && synced.has(r.symbol))),
        ...ok.flatMap(r => r.records),
      ]);
      if (silent) return;
      if (ok.length === 0) toast('股利同步失敗，請稍後再試', 'error');
      else if (failed > 0) toast(`股利已同步，${failed} 檔查詢失敗`, 'error');
      else toast('股利資料已同步');
    } catch {
      if (!silent) toast('同步失敗，請稍後再試', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [stockItems, soldStocks, stockQuotes, setDividendRecords, toast]);

  const hasData = stockItems.length + soldStocks.length > 0;
  // 確認登入前可能是訪客範例持股、雲端載入前可能是舊快取(寫入也會被拒絕),都還不能同步
  const { sessionStatus } = useRepositories();
  const { ready: stateReady } = useAppStateContext();
  const confirmed = sessionStatus !== 'loading' && stateReady;
  useEffect(() => {
    // 持股資料可能在掛載後才載入,等有持股再同步
    if (!auto || autoSynced || !confirmed || !hasData) return;
    autoSynced = true;
    sync({ silent: true });
  }, [auto, confirmed, hasData, sync]);

  return { sync, isSyncing };
}
