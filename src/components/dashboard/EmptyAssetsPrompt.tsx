"use client";

import { LayoutGrid, Wand2 } from 'lucide-react';
import { PersonaPicker } from '../onboarding/DemoDialogs';
import type { DemoPersonaKey } from '../../lib/demoData';

/** 還沒有任何資產項目時:建立常用類別,或(完全沒資料時)載入範例 */
export function EmptyAssetsPrompt({ canApplyTemplates, onApplyTemplates, canLoadDemo, onPickPersona }: {
  canApplyTemplates: boolean;
  onApplyTemplates: () => void;
  canLoadDemo: boolean;
  onPickPersona: (key: DemoPersonaKey) => void;
}) {
  return (
    <div className="bg-white border border-dashed border-indigo-200 rounded-2xl p-6 text-center">
      <p className="text-sm font-semibold text-gray-800">還沒有任何資產項目</p>
      <p className="text-xs text-gray-500 mt-1 leading-relaxed">
        從最常見的開始：銀行存款 → 投資 → 房子車子。不用很精確，先填大概的數字，之後隨時可以修改。
      </p>
      <div className="flex flex-wrap justify-center gap-2 mt-4">
        {canApplyTemplates && (
          <button
            onClick={onApplyTemplates}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-lg text-xs font-semibold hover:bg-indigo-700 transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            建立常用類別（流動資金／投資／固定資產／應收款）
          </button>
        )}
      </div>
      {canLoadDemo && (
        <div className="mt-5 text-left">
          <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-gray-600 mb-2">
            <Wand2 className="w-3.5 h-3.5 text-indigo-500" />
            還沒準備好？先載入範例看看效果
          </p>
          <PersonaPicker onPick={onPickPersona} />
        </div>
      )}
    </div>
  );
}
