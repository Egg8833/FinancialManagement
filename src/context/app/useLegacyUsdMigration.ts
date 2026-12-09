"use client";

import { useEffect, useEffectEvent, useRef } from 'react';
import { useSettingsContext } from '../SettingsContext';
import { useRepositories } from '../RepositoryContext';
import { useAppStateContext } from '../AppStateContext';
import { LEGACY_USD_KEY, LEGACY_USD_STORAGE_KEY, withLegacyUsd } from '../../lib/fx';

/** 讀訪客模式 localStorage 裡的舊版美元匯率;讀不到或格式不對回 undefined */
function readLocalLegacyUsd(): unknown {
  try {
    const raw = window.localStorage.getItem(LEGACY_USD_STORAGE_KEY);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * 舊資料搬移:美元匯率以前存在獨立的 usdToTwd 設定,現在改存 fxRates.USD。
 * 匯率表還沒有美元匯率時,把舊值補進去(只補一次;已有美元匯率就不動)。
 * 雲端模式等 app_state 載入完成才執行,避免寫入被拒絕或覆蓋雲端值。
 */
export function useLegacyUsdMigration(syncing: boolean): void {
  const { mode, sessionStatus } = useRepositories();
  const { ready, getValue } = useAppStateContext();
  const { fxRates, setFxRates } = useSettingsContext();
  const done = useRef(false);

  const run = useEffectEvent(() => {
    if (done.current || sessionStatus === 'loading' || syncing || !ready) return;
    done.current = true;
    const legacy = mode === 'cloud' ? getValue(LEGACY_USD_KEY) : readLocalLegacyUsd();
    if (withLegacyUsd(fxRates, legacy) === fxRates) return;
    setFxRates(prev => withLegacyUsd(prev, legacy));
  });

  // 切換訪客/雲端模式時重新檢查一次
  useEffect(() => {
    done.current = false;
  }, [mode]);

  useEffect(() => {
    run();
  }, [syncing, sessionStatus, ready, mode]);
}
