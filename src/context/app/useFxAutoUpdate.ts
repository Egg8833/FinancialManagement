"use client";

import { useEffect, useEffectEvent, useRef } from 'react';
import { useSettingsContext } from '../SettingsContext';
import { useRepositories } from '../RepositoryContext';
import { localDateStr } from '../../lib/dateUtils';
import { FOREIGN_CURRENCIES, fxSymbol, parseFxQuotes, type FxRates } from '../../lib/fx';

/** 向報價 API 查所有支援外幣對台幣的匯率;失敗時丟錯 */
export async function fetchFxRates(): Promise<FxRates> {
  const symbols = FOREIGN_CURRENCIES.map(fxSymbol).join(',');
  const res = await fetch(`/api/quote?symbols=${encodeURIComponent(symbols)}`);
  if (!res.ok) throw new Error(`quote ${res.status}`);
  const rates = parseFxQuotes(await res.json());
  if (Object.keys(rates).length === 0) throw new Error('no fx data');
  return rates;
}

/**
 * 每天第一次開網頁時自動更新匯率(使用者可在設定頁關閉)。
 * 美元匯率同時寫入 usdToTwd,讓股票、股利與外幣資產用同一個匯率。
 * 雲端資料載入完成前不寫入(避免被拒絕或覆蓋雲端值)。
 */
export function useFxAutoUpdate(assetsLoading: boolean): void {
  const { sessionStatus } = useRepositories();
  const { fxAutoUpdate, fxUpdatedAt, setFxRates, setFxUpdatedAt, setUsdToTwd } = useSettingsContext();
  const attempted = useRef('');

  const run = useEffectEvent(() => {
    const today = localDateStr();
    if (sessionStatus === 'loading' || assetsLoading) return;
    if (!fxAutoUpdate || fxUpdatedAt === today || attempted.current === today) return;
    attempted.current = today;
    fetchFxRates()
      .then(rates => {
        setFxRates(prev => ({ ...prev, ...rates }));
        if (rates.USD) setUsdToTwd(Math.round(rates.USD * 1000) / 1000);
        setFxUpdatedAt(today);
      })
      .catch(() => { /* 查不到就沿用舊匯率,明天再試 */ });
  });

  useEffect(() => {
    run();
  }, [assetsLoading, sessionStatus, fxAutoUpdate, fxUpdatedAt]);
}
