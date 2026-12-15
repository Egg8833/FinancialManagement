"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useSession } from 'next-auth/react';
import type { AssetCategory, LiabilityItem, AssetSnapshot } from '../types';
import type { EntityRepository } from '../repositories/types';
import { createLocalRepository } from '../repositories/localRepository';
import { createRemoteRepository } from '../repositories/remoteRepository';
import { DEFAULT_DEMO_ASSETS, DEFAULT_DEMO_LIABILITIES } from '../lib/demoData';
import { clearCloudCache, hasCloudCache, setCloudCacheUser } from '../lib/cloudCache';
import { hasGuestHint, setGuestHint } from '../lib/guestHint';

export const LOCAL_KEYS = {
  assets: 'app-assets-v1',
  liabilities: 'app-liabilities-v1',
  snapshots: 'app-snapshots-v1',
} as const;

/**
 * 訪客首次進站的示範資料（雙薪家庭人設，完整定義見 src/lib/demoData.ts）。
 * 注意：首頁以「流動資金中含 id 為 l1 的項目」判斷是否仍為示範資料。
 */
export const initialAssets: AssetCategory[] = DEFAULT_DEMO_ASSETS;
export const initialLiabilities: LiabilityItem[] = DEFAULT_DEMO_LIABILITIES;

export type Repos = {
  assets: EntityRepository<AssetCategory>;
  liabilities: EntityRepository<LiabilityItem>;
  snapshots: EntityRepository<AssetSnapshot>;
};

interface RepositoryContextType {
  repos: Repos;
  mode: 'guest' | 'cloud';
  sessionStatus: 'loading' | 'authenticated' | 'unauthenticated';
  /** 上次確認是未登入:登入狀態確認前可直接顯示訪客資料 */
  guestHinted: boolean;
}

const RepositoryContext = createContext<RepositoryContextType | undefined>(undefined);

export function useRepositories() {
  const ctx = useContext(RepositoryContext);
  if (!ctx) throw new Error('useRepositories must be used within RepositoryProvider');
  return ctx;
}

const noopSubscribe = () => () => {};

export function RepositoryProvider({ children }: { children: ReactNode }) {
  const { status, data: session } = useSession();
  // 這個瀏覽器最近有登入過(有本機雲端快取):不等確認登入就先進雲端模式,
  // 先顯示上次的資料、同時開始拉雲端資料;確認未登入時再退回訪客模式。
  // 伺服器輸出與 hydration 一律視為沒有快取,避免不一致。
  const hinted = useSyncExternalStore(noopSubscribe, hasCloudCache, () => false);
  const mode: 'guest' | 'cloud' = status === 'authenticated' || (status === 'loading' && hinted) ? 'cloud' : 'guest';
  const guestHinted = useSyncExternalStore(noopSubscribe, hasGuestHint, () => false);

  const userId = session?.user?.id;
  useEffect(() => {
    if (status === 'authenticated' && userId) { setCloudCacheUser(userId); setGuestHint(false); }
    else if (status === 'unauthenticated') { clearCloudCache(); setGuestHint(true); }
  }, [status, userId]);

  const repos = useMemo<Repos>(() => (
    mode === 'cloud'
      ? {
          assets: createRemoteRepository<AssetCategory>('/api/user/assets', 'assets'),
          liabilities: createRemoteRepository<LiabilityItem>('/api/user/liabilities', 'liabilities'),
          snapshots: createRemoteRepository<AssetSnapshot>('/api/user/snapshots', 'snapshots'),
        }
      : {
          assets: createLocalRepository<AssetCategory>(LOCAL_KEYS.assets, initialAssets),
          liabilities: createLocalRepository<LiabilityItem>(LOCAL_KEYS.liabilities, initialLiabilities),
          snapshots: createLocalRepository<AssetSnapshot>(LOCAL_KEYS.snapshots, []),
        }
  ), [mode]);

  // 登入狀態每次重新確認(例如切回分頁)都會讓這裡重新渲染;value 固定下來,
  // 底下的資產、收支等 context 與各頁面才不會跟著全部重新渲染
  const value = useMemo(
    () => ({ repos, mode, sessionStatus: status, guestHinted }),
    [repos, mode, status, guestHinted],
  );

  return (
    <RepositoryContext.Provider value={value}>
      {children}
    </RepositoryContext.Provider>
  );
}
