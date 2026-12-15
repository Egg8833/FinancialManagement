"use client";

import { createContext, useContext, useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useRepositories } from './RepositoryContext';
import { createRemoteRepository } from '../repositories/remoteRepository';
import { createAppStateStore, type AppStateSnapshot, type StateEntry } from '../lib/appStateStore';
import { useToast } from './ToastContext';
import { ApiError } from '../lib/apiClient';
import { cacheCloudPart, getCachedPart } from '../lib/cloudCache';
import { subscribeReturnToPage } from '../lib/returnToPage';

export type { StateEntry };

interface AppStateContextType {
  /** 雲端模式下,是否已成功載入雲端資料;訪客模式恆為 true。未 ready 時所有寫入都會被拒絕。 */
  ready: boolean;
  /** 載入中,目前的值是上次的本機快取(只供顯示) */
  cached: boolean;
  /** 讀取目前值(非響應式);元件要隨值更新請用 useAppStateValue(key) */
  getValue: (key: string) => unknown;
  /** 讀取整份鍵值表(非響應式;訪客模式為空物件) */
  getMap: () => Record<string, unknown>;
  /** 訂閱 store 變動(供 useSyncExternalStore 使用) */
  subscribe: (listener: () => void) => () => void;
  /** 樂觀更新 + 背景持久化;永不 reject(失敗時已處理還原與提示),回傳是否成功 */
  setValue: (key: string, value: unknown) => Promise<boolean>;
  /** 函式型更新:以「最新」值(含尚未完成的樂觀更新)為基礎計算,連續呼叫不會吃掉更新 */
  updateValue: (key: string, updater: (prev: unknown) => unknown, defaultValue: unknown) => Promise<boolean>;
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined);

export function useAppStateContext() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppStateContext must be used within AppStateProvider');
  return ctx;
}

/**
 * 只訂閱單一 key:其他 key 寫入時不會讓元件重新渲染
 * (store 寫入時以 spread 保留其他 key 的原參考,useSyncExternalStore 以 Object.is 比對)。
 */
export function useAppStateValue(key: string): unknown {
  const { subscribe, getValue } = useAppStateContext();
  return useSyncExternalStore(subscribe, () => getValue(key), () => undefined);
}

const GUEST_SNAPSHOT: AppStateSnapshot = { status: 'ready', map: {} };
const noopSubscribe = () => () => {};

/**
 * 雲端模式下,登入後一次性拉取所有 app_state 列(貸款、股票、現金流、目標、FIRE 設定…)。
 * 每次進入雲端模式都建立新的 store(初始為 loading),所以「剛從訪客切到雲端」的那一輪 render
 * 也會正確回報 not ready,不會把訪客/預設值當成雲端資料或寫回雲端。
 * 訪客模式不啟用(ready 恆為 true、map 恆為空),各網域改由 useSyncedState 走 localStorage。
 */
export function AppStateProvider({ children }: { children: ReactNode }) {
  const { mode } = useRepositories();
  const { toast } = useToast();

  const { store, cachedMap } = useMemo(() => {
    if (mode !== 'cloud') return { store: null, cachedMap: undefined };
    const initialMap = getCachedPart<Record<string, unknown>>('state');
    return {
      cachedMap: initialMap,
      store: createAppStateStore(createRemoteRepository<StateEntry>('/api/user/state'), {
        initialMap,
        onConflict: () => toast('資料已在其他裝置修改，已重新載入', 'error'),
        onError: () => toast('儲存失敗，變更已還原', 'error'),
        // 401:確認登入前先開始載入,但其實已登出(登入過期);稍後會退回訪客模式,不需提示
        onLoadError: e => {
          if (!(e instanceof ApiError && e.status === 401)) toast('載入雲端資料失敗，請重新整理頁面', 'error', { sticky: true });
        },
      }),
    };
  }, [mode, toast]); // toast 為穩定參考,不會造成重建

  useEffect(() => {
    if (!store) return;
    void store.load();
    // 伺服器確認過的資料寫回本機快取,下次開站可先顯示
    const unsubscribeCache = store.subscribe(() => {
      const snap = store.getSnapshot();
      if (snap.status === 'ready') cacheCloudPart('state', snap.map);
    });
    // 離開分頁一段時間後回來:重新載入,帶入其他裝置的修改。
    // load() 會保留寫入中鍵的樂觀值,重新載入失敗也保留現有資料。
    const unsubscribeReturn = subscribeReturnToPage(() => { void store.load(); });
    return () => { unsubscribeCache(); unsubscribeReturn(); };
  }, [store]);

  // Provider 只訂閱 status;各 key 的值由 useAppStateValue 個別訂閱
  const status = useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    () => (store ? store.getSnapshot().status : GUEST_SNAPSHOT.status),
    () => GUEST_SNAPSHOT.status,
  );

  const ready = status === 'ready';
  const cached = status === 'loading' && cachedMap !== undefined;
  const subscribe = store ? store.subscribe : noopSubscribe;
  const getValue = useCallback((key: string) => store?.getSnapshot().map[key], [store]);
  const getMap = useCallback(() => store?.getSnapshot().map ?? GUEST_SNAPSHOT.map, [store]);
  const setValue = useCallback(
    (key: string, value: unknown) => (store ? store.setValue(key, value) : Promise.resolve(false)),
    [store],
  );
  const updateValue = useCallback(
    (key: string, updater: (prev: unknown) => unknown, defaultValue: unknown) =>
      (store ? store.updateValue(key, updater, defaultValue) : Promise.resolve(false)),
    [store],
  );

  const value = useMemo(
    () => ({ ready, cached, getValue, getMap, subscribe, setValue, updateValue }),
    [ready, cached, getValue, getMap, subscribe, setValue, updateValue],
  );

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
}
