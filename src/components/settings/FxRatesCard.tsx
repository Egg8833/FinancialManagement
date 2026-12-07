"use client";

import { useState } from 'react';
import { RefreshCw, Globe } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { fetchFxRates } from '../../context/app/useFxAutoUpdate';
import { CURRENCY_LABELS, FOREIGN_CURRENCIES, rateFor } from '../../lib/fx';
import { localDateStr } from '../../lib/dateUtils';

/** 設定頁:外幣匯率(每日自動更新開關、手動更新、目前匯率) */
export function FxRatesCard() {
  const { fxRates, setFxRates, fxUpdatedAt, setFxUpdatedAt, fxAutoUpdate, setFxAutoUpdate, usdToTwd, setUsdToTwd } = useSettingsContext();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const rates = await fetchFxRates();
      setFxRates(prev => ({ ...prev, ...rates }));
      if (rates.USD) setUsdToTwd(Math.round(rates.USD * 1000) / 1000);
      setFxUpdatedAt(localDateStr());
      toast('匯率已更新');
    } catch {
      toast('匯率更新失敗，請稍後再試', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Globe className="w-5 h-5 text-indigo-600" />
          <h3 className="text-base font-bold text-gray-900">外幣匯率</h3>
        </div>
        <p className="text-sm text-gray-500 mt-1">
          資產項目可用外幣登錄（在資產卡片新增或編輯項目時選擇幣別），依下列匯率換算台幣。
        </p>
      </div>
      <div className="p-6 space-y-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={fxAutoUpdate}
            onChange={e => setFxAutoUpdate(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-indigo-600"
          />
          <span className="text-sm text-gray-700">
            每天自動更新匯率
            <span className="block text-xs text-gray-400 mt-0.5">
              每天第一次開網頁時從 Yahoo Finance 取得最新匯率，美元匯率也會一併更新（會覆蓋上方手動輸入的 USD 匯率）。
            </span>
          </span>
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FOREIGN_CURRENCIES.map(c => {
            const rate = rateFor(c, fxRates, usdToTwd);
            return (
              <div key={c} className="rounded-xl bg-gray-50 px-3 py-2">
                <p className="text-xs text-gray-500">{c} {CURRENCY_LABELS[c]}</p>
                <p className="text-sm font-semibold text-gray-900 tabular-nums">{rate === null ? '—' : rate.toLocaleString('en-US', { maximumFractionDigits: 4 })}</p>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-gray-400">{fxUpdatedAt ? `最後更新：${fxUpdatedAt}` : '尚未更新過匯率'}</p>
          <button
            onClick={() => { void refresh(); }}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-white text-indigo-600 border border-indigo-200 rounded-xl text-sm font-medium hover:bg-indigo-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            立即更新匯率
          </button>
        </div>
      </div>
    </div>
  );
}
