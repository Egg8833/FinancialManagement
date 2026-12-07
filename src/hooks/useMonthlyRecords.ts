"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { useStickyState } from './useStickyState';
import { useRepositories } from '../context/RepositoryContext';
import { useAppStateContext } from '../context/AppStateContext';
import {
  LEGACY_MONTHLY_KEY, hasLegacyMonthlyData, mergeMonthlyRecords, monthlyStorageKeys, planMonthlyWrites,
  type MonthlyRecords,
} from '../lib/monthlyRecordsStorage';

const EMPTY: MonthlyRecords = {};
const LOCAL_STORAGE_KEY = 'app-monthly-records-v1';

/**
 * 每月收支。訪客模式:整包存 localStorage(與以往相同)。
 * 雲端模式:依年份拆成多個 app_state 鍵,只上傳有變動的年度;舊版整包鍵會在載入後自動搬移並清空。
 * 對外簽名與 useSyncedState 相同。
 */
export function useMonthlyRecords(): [MonthlyRecords, Dispatch<SetStateAction<MonthlyRecords>>] {
  const { mode } = useRepositories();
  const [localValue, setLocalValue] = useStickyState<MonthlyRecords>(EMPTY, LOCAL_STORAGE_KEY);
  const { ready, subscribe, getMap, setValue } = useAppStateContext();

  // 合併結果快取:只有相關鍵的值參考改變時才重算,其他設定寫入不會產生新物件
  const cacheRef = useRef<{ deps: unknown[]; merged: MonthlyRecords }>({ deps: [], merged: EMPTY });
  const getMerged = useCallback((): MonthlyRecords => {
    const map = getMap();
    const keys = monthlyStorageKeys(map);
    const deps: unknown[] = keys.flatMap(k => [k, map[k]]);
    const cache = cacheRef.current;
    if (deps.length === cache.deps.length && deps.every((d, i) => d === cache.deps[i])) return cache.merged;
    const merged = keys.length ? mergeMonthlyRecords(map) : EMPTY;
    cacheRef.current = { deps, merged };
    return merged;
  }, [getMap]);
  const cloudValue = useSyncExternalStore(subscribe, getMerged, () => EMPTY);

  const setCloudValue = useCallback<Dispatch<SetStateAction<MonthlyRecords>>>((next) => {
    if (!ready) return;
    // 以 store 的最新值為基礎(含尚未完成的樂觀更新),連續呼叫不會吃掉更新
    const map = getMap();
    const prev = mergeMonthlyRecords(map);
    const value = typeof next === 'function' ? next(prev) : next;
    const migrating = hasLegacyMonthlyData(map);
    const writes = planMonthlyWrites(prev, value, migrating);
    void (async () => {
      const results = await Promise.all(writes.map(w => setValue(w.key, w.value)));
      // 所有年度都寫入成功後才清空舊鍵,中途失敗時舊資料仍在、合併讀取結果不變
      if (migrating && results.every(Boolean)) await setValue(LEGACY_MONTHLY_KEY, {});
    })();
  }, [ready, getMap, setValue]);

  // 舊版整包資料(或訪客資料匯入雲端時寫入的舊鍵)自動搬移到年度鍵。
  // 每個 session 只主動嘗試一次(失敗不重試迴圈);之後任何一次編輯也會順帶完成搬移。
  const migrationTriedRef = useRef(false);
  const needsMigration = mode === 'cloud' && ready && cloudValue !== EMPTY && hasLegacyMonthlyData(getMap());
  useEffect(() => {
    if (!needsMigration || migrationTriedRef.current) return;
    migrationTriedRef.current = true;
    setCloudValue(prev => prev);
  }, [needsMigration, setCloudValue]);

  if (mode !== 'cloud') return [localValue, setLocalValue];
  return [cloudValue, setCloudValue];
}
