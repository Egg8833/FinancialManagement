"use client";

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useSession } from 'next-auth/react';
import type { AssetCategory, LiabilityItem, AssetSnapshot } from '../types';
import type { EntityRepository } from '../repositories/types';
import { createLocalRepository } from '../repositories/localRepository';
import { createRemoteRepository } from '../repositories/remoteRepository';
import { DEFAULT_DEMO_ASSETS, DEFAULT_DEMO_LIABILITIES, LEGACY_DEMO } from '../lib/demoData';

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

/** 舊版示範資料（定義搬到 src/lib/demoData.ts，這裡保留 re-export 維持相容） */
export const legacyInitialAssets: AssetCategory[] = LEGACY_DEMO.assets;
export const legacyInitialLiabilities: LiabilityItem[] = LEGACY_DEMO.liabilities;

export type Repos = {
  assets: EntityRepository<AssetCategory>;
  liabilities: EntityRepository<LiabilityItem>;
  snapshots: EntityRepository<AssetSnapshot>;
};

interface RepositoryContextType {
  repos: Repos;
  mode: 'guest' | 'cloud';
  sessionStatus: 'loading' | 'authenticated' | 'unauthenticated';
}

const RepositoryContext = createContext<RepositoryContextType | undefined>(undefined);

export function useRepositories() {
  const ctx = useContext(RepositoryContext);
  if (!ctx) throw new Error('useRepositories must be used within RepositoryProvider');
  return ctx;
}

export function RepositoryProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const mode: 'guest' | 'cloud' = status === 'authenticated' ? 'cloud' : 'guest';

  const repos = useMemo<Repos>(() => (
    mode === 'cloud'
      ? {
          assets: createRemoteRepository<AssetCategory>('/api/user/assets'),
          liabilities: createRemoteRepository<LiabilityItem>('/api/user/liabilities'),
          snapshots: createRemoteRepository<AssetSnapshot>('/api/user/snapshots'),
        }
      : {
          assets: createLocalRepository<AssetCategory>(LOCAL_KEYS.assets, initialAssets),
          liabilities: createLocalRepository<LiabilityItem>(LOCAL_KEYS.liabilities, initialLiabilities),
          snapshots: createLocalRepository<AssetSnapshot>(LOCAL_KEYS.snapshots, []),
        }
  ), [mode]);

  return (
    <RepositoryContext.Provider value={{ repos, mode, sessionStatus: status }}>
      {children}
    </RepositoryContext.Provider>
  );
}
