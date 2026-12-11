"use client";

import { useState } from 'react';
import { LayoutDashboard, FileSpreadsheet, PenLine, X, Cloud, HardDrive } from 'lucide-react';
import { useDataActions, usePortfolioSummary } from '../context/AppContext';
import { useAssetContext } from '../context/AssetContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useRepositories } from '../context/RepositoryContext';
import { useEscape } from '../hooks/useEscape';
import { isDemoAssets } from '../lib/demoData';
import { PersonaPicker } from './onboarding/DemoDialogs';
import { ImportModal } from './ImportModal';

/**
 * 第一次進站的歡迎視窗：讓使用者選擇「先看範例（三種人設）」、「從空白開始」或「匯入 Excel」。
 * 只在尚未完成引導、且目前是範例資料或完全沒有資料時出現；已有自己資料的使用者不會看到。
 */
export function OnboardingWizard() {
  const { onboardingDone, setOnboardingDone } = useSettingsContext();
  const { assets, liabilities } = useAssetContext();
  const { syncing } = usePortfolioSummary();
  const { loadDemoDataset, clearDemoData } = useDataActions();
  const { mode } = useRepositories();
  const [showImport, setShowImport] = useState(false);

  const hasNoData = assets.every(cat => cat.items.length === 0) && liabilities.length === 0;
  const visible = !syncing && !showImport && !onboardingDone && (isDemoAssets(assets) || hasNoData);
  const finish = () => setOnboardingDone(true);
  useEscape(finish, visible);

  if (syncing) return null;
  if (showImport) {
    return <ImportModal onClose={() => { setShowImport(false); setOnboardingDone(true); }} />;
  }
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl p-6 sm:p-8 relative my-auto">
        <button
          onClick={finish}
          className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label="略過，先自己逛逛"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="bg-indigo-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
          <LayoutDashboard className="w-6 h-6 text-indigo-600" />
        </div>
        <h2 className="text-xl font-bold text-gray-900">歡迎使用資產羅盤 👋</h2>
        <p className="text-sm text-gray-600 leading-relaxed mt-2">
          把存款、投資、房子、貸款和每月收支放在同一頁，一眼看懂自己的財務狀況。想怎麼開始？
        </p>
        <p className="flex items-center gap-1.5 text-xs text-gray-400 mt-2">
          {mode === 'cloud'
            ? <><Cloud className="w-3.5 h-3.5" /> 已登入：資料會同步到你的雲端帳號</>
            : <><HardDrive className="w-3.5 h-3.5" /> 未登入：資料只存在這台裝置的瀏覽器，之後可登入 Google 同步</>}
        </p>

        <p className="text-sm font-semibold text-gray-900 mt-6 mb-2">① 先看範例，選一個最像你的情境</p>
        <PersonaPicker onPick={key => { loadDemoDataset(key); finish(); }} />
        <p className="text-xs text-gray-400 mt-2">範例資料隨時可在首頁一鍵清除，或換成其他情境。</p>

        <p className="text-sm font-semibold text-gray-900 mt-6 mb-2">② 或直接開始輸入</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            onClick={() => { clearDemoData({ keepCategories: true }); finish(); }}
            className="flex items-start gap-3 text-left p-3 rounded-xl border border-gray-200 hover:border-indigo-400 hover:bg-indigo-50 transition-colors"
          >
            <PenLine className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <span>
              <span className="block text-sm font-bold text-gray-900">從空白開始</span>
              <span className="block text-xs text-gray-500 mt-0.5">已建好常用類別，填入金額即可</span>
            </span>
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="flex items-start gap-3 text-left p-3 rounded-xl border border-gray-200 hover:border-indigo-400 hover:bg-indigo-50 transition-colors"
          >
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <span className="block text-sm font-bold text-gray-900">匯入 Excel / CSV</span>
              <span className="block text-xs text-gray-500 mt-0.5">已有記帳表？直接匯入最快</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
