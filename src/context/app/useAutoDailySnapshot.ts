"use client";

import { useEffect, useEffectEvent } from 'react';
import { useRepositories } from '../RepositoryContext';
import { useStockContext } from '../StockContext';
import { useAssetContext } from '../AssetContext';
import { localDateStr } from '../../lib/dateUtils';

/**
 * 每天第一次打開網頁時自動記錄當天快照。
 * 只在報價更新、總額變動或資料載入完成時檢查;有持股時等第一筆報價回來才記錄(避免以成本價入帳)。
 */
export function useAutoDailySnapshot(params: {
  assetsLoading: boolean;
  netWorth: number;
  takeSnapshot: () => void;
}): void {
  const { assetsLoading, netWorth, takeSnapshot } = params;
  const { sessionStatus } = useRepositories();
  const { stockItems, lastUpdated } = useStockContext();
  const { snapshots, totalAssets, totalLiabilities } = useAssetContext();

  const check = useEffectEvent(() => {
    if (sessionStatus === 'loading' || assetsLoading) return;
    if (stockItems.length > 0 && !lastUpdated) return;
    if (snapshots[snapshots.length - 1]?.date === localDateStr()) return;
    takeSnapshot();
  });

  useEffect(() => {
    check();
  }, [lastUpdated, totalAssets, totalLiabilities, netWorth, assetsLoading, sessionStatus]);
}
