"use client";

import { Sparkles, X } from 'lucide-react';
import { PersonaPicker } from '../onboarding/DemoDialogs';
import type { DemoPersonaKey, detectDemoPersona } from '../../lib/demoData';

/** 總覽頁頂端的「目前是範例資料」說明:可切換範例情境、清除範例或先關閉提示 */
export function DemoDataBanner({ persona: demoPersona, onPickPersona, onClearDemo, onDismiss }: {
  persona: ReturnType<typeof detectDemoPersona>;
  onPickPersona: (key: DemoPersonaKey) => void;
  onClearDemo: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="mb-6 flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4">
      <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-amber-900">
          目前顯示的是「範例資料」{demoPersona ? `：${demoPersona.emoji} ${demoPersona.label}` : ''}
        </p>
        <p className="text-xs text-amber-700 mt-1 leading-relaxed">
          {demoPersona ? `${demoPersona.summary}。` : ''}
          所有頁面（收支、投資、負債、FIRE）都已填好同一套範例，可以先到處逛逛看看效果。
          你可以直接修改這些項目，或清除範例後開始輸入自己的資料。
        </p>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="text-xs text-amber-700">換個情境看看：</span>
          <PersonaPicker size="sm" activeKey={demoPersona?.key ?? null} onPick={onPickPersona} />
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            onClick={onClearDemo}
            className="px-3 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg hover:bg-amber-700 transition-colors"
          >
            清除範例，開始輸入我的資料
          </button>
          <button
            onClick={onDismiss}
            className="px-3 py-1.5 bg-white text-amber-800 border border-amber-200 text-xs font-semibold rounded-lg hover:bg-amber-100 transition-colors"
          >
            先繼續看看
          </button>
        </div>
      </div>
      <button
        onClick={onDismiss}
        className="shrink-0 p-1 text-amber-400 hover:text-amber-600 transition-colors"
        aria-label="關閉範例資料提示"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
