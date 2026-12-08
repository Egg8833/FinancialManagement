"use client";

import { FOREIGN_CURRENCIES } from '../../lib/fx';
import { buildAssetDraft, type AssetDraft } from '../../lib/assetDraft';
import type { AssetCurrency } from '../../types';
import { useSettingsContext } from '../../context/SettingsContext';

export type { AssetDraft };

/** 依幣別把輸入金額轉成 AssetDraft;外幣沒有匯率時回傳 null */
export function useBuildDraft() {
  const { fxRates, usdToTwd } = useSettingsContext();
  return (name: string, currency: AssetCurrency, input: number, apyText = '') =>
    buildAssetDraft({ name, currency, input, apyText, fxRates, usdToTwd });
}

export function CurrencySelect({ value, onChange }: { value: AssetCurrency; onChange: (c: AssetCurrency) => void }) {
  return (
    <select
      aria-label="幣別"
      value={value}
      onChange={e => onChange(e.target.value as AssetCurrency)}
      className="w-full text-sm border border-gray-300 rounded px-1 py-1 outline-none focus:border-indigo-500 bg-white"
    >
      <option value="TWD">TWD</option>
      {FOREIGN_CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
    </select>
  );
}

/** 年利率輸入框(選填) */
export function ApyInput({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter: () => void }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      max={100}
      step={0.01}
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') onEnter(); }}
      placeholder="選填"
      aria-label="年利率（%）"
      className="w-full text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-indigo-500 text-right"
    />
  );
}

export const NO_RATE_MSG = '尚無此幣別匯率，請到設定頁按「立即更新匯率」';
