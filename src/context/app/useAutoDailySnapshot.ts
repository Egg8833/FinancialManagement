"use client";

import { useEffect, useEffectEvent } from 'react';
import { useRepositories } from '../RepositoryContext';
import { useStockContext } from '../StockContext';
import { useAssetContext } from '../AssetContext';
import { localDateStr } from '../../lib/dateUtils';
import { useQuoteStatus } from '../../hooks/useQuoteStatus';
import { shouldDeferSnapshot } from '../../lib/quoteStatus';

/**
 * 每天第一次打開網頁時自動記錄當天快照。
 * 只在報價更新、總額變動或資料載入完成時檢查;等第一筆報價回來才記錄(避免以成本價入帳、讓快照帶到大盤指數)。
 */
export function useAutoDailySnapshot(params: {
  /** 雲端資料尚未經伺服器確認(不能以快取資料記錄快照) */
  syncing: boolean;
  netWorth: number;
  takeSnapshot: () => void;
}): void {
  const { syncing, netWorth, takeSnapshot } = params;
  const { sessionStatus } = useRepositories();
  const { stockItems, lastUpdated, quoteError } = useStockContext();
  const { snapshots, totalAssets, totalLiabilities } = useAssetContext();
  const deferForQuotes = shouldDeferSnapshot(useQuoteStatus());

  const check = useEffectEvent(() => {
    if (sessionStatus === 'loading' || syncing) return;
    if (stockItems.length > 0 && !lastUpdated) return;
    // 等第一次報價(含大盤指數)回來再記錄,快照才會帶到當天大盤;查詢失敗就不等
    if (!lastUpdated && !quoteError) return;
    // 查價失敗、有持股只能以成本計:記下來的淨值會失真,等下次查價成功再記
    if (deferForQuotes) return;
    if (snapshots[snapshots.length - 1]?.date === localDateStr()) return;
    takeSnapshot();
  });

  useEffect(() => {
    check();
  }, [lastUpdated, quoteError, deferForQuotes, totalAssets, totalLiabilities, netWorth, syncing, sessionStatus]);
}
