"use client";

import { useState } from 'react';
import { LayoutDashboard, FileSpreadsheet, PenLine, X, Cloud, HardDrive, Eye } from 'lucide-react';
import { useDataActions, usePortfolioSummary } from '../context/AppContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useRepositories } from '../context/RepositoryContext';
import { useEscape } from '../hooks/useEscape';
import { useDemoStatus } from '../hooks/useDemoStatus';
import { PersonaPicker } from './onboarding/DemoDialogs';
import { ImportModal } from './lazyDialogs';

/**
 * 第一次進站的歡迎視窗：一個主要按鈕「開始填我的資料」,下面小字連結「先看範例」「匯入 Excel / CSV」,
 * 選擇少、手機一屏看得完。
 * 只在尚未完成引導、且沒有任何自己的資料時出現（全新或只有範例）。
 * 自己的資料裡還混著範例也不出現：在這裡選範例情境會把整份資料換成範例。
 */
export function OnboardingWizard() {
  const { onboardingDone, setOnboardingDone } = useSettingsContext();
  const { syncing } = usePortfolioSummary();
  const { loadDemoDataset, clearDemoData } = useDataActions();
  const { mode } = useRepositories();
  const [showImport, setShowImport] = useState(false);
  const [showPersonas, setShowPersonas] = useState(false);

  const { noOwnData } = useDemoStatus();
  const visible = !syncing && !showImport && !onboardingDone && noOwnData;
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

        <button
          onClick={() => { clearDemoData({ keepCategories: true }); finish(); }}
          className="mt-6 w-full flex items-center justify-center gap-2 min-h-12 px-4 py-3 bg-indigo-600 text-white rounded-xl text-base font-bold hover:bg-indigo-700 transition-colors shadow-sm"
        >
          <PenLine className="w-5 h-5" />
          開始填我的資料
        </button>
        <p className="text-xs text-gray-500 text-center mt-2">已建好常用類別，填入金額即可，不用很精確。</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm">
          <button
            onClick={() => setShowPersonas(v => !v)}
            aria-expanded={showPersonas}
            className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline underline-offset-2"
          >
            <Eye className="w-4 h-4" /> 先看範例
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1 font-medium text-gray-600 hover:text-indigo-600 hover:underline underline-offset-2"
          >
            <FileSpreadsheet className="w-4 h-4" /> 匯入 Excel / CSV
          </button>
        </div>

        {showPersonas && (
          <div className="mt-4">
            <p className="text-xs text-gray-500 mb-2">選一個最像你的情境（數字都是假的，隨時可以一鍵清除）：</p>
            <PersonaPicker onPick={key => { loadDemoDataset(key); finish(); }} />
          </div>
        )}
      </div>
    </div>
  );
}
