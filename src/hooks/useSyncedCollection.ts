"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { EntityRepository } from '../repositories/types';
import { cacheCloudPart } from '../lib/cloudCache';
import { subscribeReturnToPage } from '../lib/returnToPage';

export async function applyOptimistic<T>(args: {
  prev: T[];
  next: T[];
  setState: (v: T[]) => void;
  persist: () => Promise<void>;
  onError: (e: unknown) => void;
}): Promise<void> {
  const { prev, next, setState, persist, onError } = args;
  setState(next);
  try {
    await persist();
  } catch (e) {
    setState(prev);
    onError(e);
  }
}

/** items 一律標記「來自哪個 repo」,避免 repo 切換瞬間把舊來源的資料當成新來源的資料。 */
export type CollectionState<T extends { id: string }> = {
  source: EntityRepository<T> | null;
  items: T[];
  status: 'ready' | 'error';
};

export type CollectionView<T> = {
  items: T[];
  /** 正在載入目前 repo 的資料 */
  loading: boolean;
  /** items 確實屬於目前 repo 且載入成功;只有 ready 時才允許寫入 */
  ready: boolean;
  /** 載入中,items 是上次的本機快取(只供顯示) */
  cached: boolean;
};

export function resolveCollectionView<T extends { id: string }>(
  state: CollectionState<T>,
  repo: EntityRepository<T>,
): CollectionView<T> {
  if (state.source !== repo) {
    // local repo 可同步讀取,切換當下即可正確呈現
    if (repo.getAllSync) return { items: repo.getAllSync(), loading: false, ready: true, cached: false };
    // remote repo 尚未載入:可先顯示同一帳號上次的快取,但絕不外洩舊來源(例如訪客 localStorage)的資料
    const cached = repo.getCached?.();
    if (cached) return { items: cached, loading: true, ready: false, cached: true };
    return { items: [], loading: true, ready: false, cached: false };
  }
  if (state.status === 'error') return { items: [], loading: false, ready: false, cached: false };
  return { items: state.items, loading: false, ready: true, cached: false };
}

/**
 * 多份資料合併看:
 * - ready:全部都載入成功(任一份載入失敗就不是),才能拿來計算並存檔
 * - displayable:全部都有資料可顯示(載入成功,或有上次的本機快取)
 */
export function summarizeViews(views: Pick<CollectionView<unknown>, 'ready' | 'cached'>[]): { ready: boolean; displayable: boolean } {
  return { ready: views.every(v => v.ready), displayable: views.every(v => v.ready || v.cached) };
}

export function useSyncedCollection<T extends { id: string }>(
  repo: EntityRepository<T>,
  onError: (e: unknown, reload: () => void) => void,
  onLoadError?: (e: unknown) => void,
) {
  const [state, setState] = useState<CollectionState<T>>(() => (
    repo.getAllSync
      ? { source: repo, items: repo.getAllSync(), status: 'ready' }
      : { source: null, items: [], status: 'ready' }
  ));
  const { items, loading, ready, cached } = resolveCollectionView(state, repo);

  // 伺服器確認過的資料寫回本機快取,下次開站可先顯示
  useEffect(() => {
    if (ready && repo.cacheKey) cacheCloudPart(repo.cacheKey, items);
  }, [ready, items, repo]);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const repoRef = useRef(repo);
  repoRef.current = repo;
  /** 送出中的寫入數;有寫入進行中時不做回到分頁的重新載入,避免雲端舊值蓋掉樂觀更新 */
  const inflightRef = useRef(0);

  // 載入失敗回呼:用最新的 onLoadError,但不因呼叫端每次傳新函式而重新載入
  const reportLoadError = useEffectEvent((e: unknown) => onLoadError?.(e));

  const reload = useCallback(() => {
    if (repo.getAllSync) {
      setState({ source: repo, items: repo.getAllSync(), status: 'ready' });
      return;
    }
    repo.getAll()
      .then(data => { if (repoRef.current === repo) setState({ source: repo, items: data, status: 'ready' }); })
      .catch(() => {});
  }, [repo]);

  useEffect(() => {
    if (repo.getAllSync) {
      // local repo:資料已同步可得,無需 loading 狀態(訪客模式行為與改版前完全相同)
      setState({ source: repo, items: repo.getAllSync(), status: 'ready' });
      return;
    }
    let alive = true;
    repo.getAll()
      .then(data => { if (alive) setState({ source: repo, items: data, status: 'ready' }); })
      .catch(e => {
        if (!alive) return;
        setState({ source: repo, items: [], status: 'error' });
        reportLoadError(e);
      });
    return () => { alive = false; };
  }, [repo]);

  // 訪客模式:其他分頁改了同一份資料時同步過來,避免本分頁顯示舊資料或之後以舊資料覆寫
  useEffect(() => {
    const key = repo.storageKey;
    if (!key) return;
    const onStorage = (e: StorageEvent) => { if (e.key === key) reload(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [repo, reload]);

  // 雲端模式:離開分頁一段時間後回來就重新載入,其他裝置的修改才會出現,
  // 也避免之後以舊資料編輯撞到版本衝突。順帶讓先前載入失敗的狀態有機會恢復。
  useEffect(() => {
    if (repo.getAllSync) return;
    return subscribeReturnToPage(() => {
      if (inflightRef.current > 0) return;
      repo.getAll()
        .then(data => {
          if (repoRef.current !== repo || inflightRef.current > 0) return;
          setState({ source: repo, items: data, status: 'ready' });
        })
        .catch(() => {});
    });
  }, [repo]);

  const apply = useCallback((next: T[], persist: (repo: EntityRepository<T>) => Promise<void>) => {
    // 資料尚未屬於目前 repo(載入中/載入失敗)時拒絕寫入:
    // next 是以過期 items 算出來的,寫進去可能覆蓋掉雲端的真實資料。
    if (!readyRef.current) return;
    void applyOptimistic({
      prev: itemsRef.current, next,
      setState: (v) => {
        // repo 已切換(例如持久化途中登出)就不要把舊 repo 的結果寫回畫面
        if (repoRef.current === repo) setState({ source: repo, items: v, status: 'ready' });
      },
      persist: async () => {
        inflightRef.current++;
        try { await persist(repo); } finally { inflightRef.current--; }
      },
      onError: (e) => onError(e, reload),
    });
  }, [repo, onError, reload]);

  const replace = useCallback(async (data: T[]) => {
    // 同 apply:資料尚未確認前,data 可能是以舊快取算出來的,整批覆蓋會蓋掉雲端的新資料
    if (!readyRef.current) throw new Error('資料尚未載入完成');
    await repo.replaceAll(data);
    if (repoRef.current === repo) setState({ source: repo, items: data, status: 'ready' });
  }, [repo]);

  return { items, loading, ready, cached, apply, replace };
}
