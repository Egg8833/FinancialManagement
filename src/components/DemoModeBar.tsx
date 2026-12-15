"use client";

import { useMemo, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { useDataActions } from '../context/AppContext';
import { useAssetContext } from '../context/AssetContext';
import { useDemoStatus } from '../hooks/useDemoStatus';
import { detectDemoPersona, type DemoPersonaKey } from '../lib/demoData';
import { ClearDemoDialog, PersonaPicker } from './onboarding/DemoDialogs';

/**
 * 全站頂端的「目前是範例資料」提示條:還沒清除範例前每一頁都看得到、不能關閉,
 * 從搜尋或分享連結直接進子頁的人也不會把範例當成真實帳戶。可換範例情境或清除範例。
 */
export function DemoModeBar() {
  const { isPureDemo, demo, own } = useDemoStatus();
  const { assets } = useAssetContext();
  const { loadDemoDataset, clearDemoData } = useDataActions();
  const persona = useMemo(() => (isPureDemo ? detectDemoPersona(assets) : null), [isPureDemo, assets]);
  const [picking, setPicking] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  if (!isPureDemo) return null;

  const pick = (key: DemoPersonaKey) => {
    loadDemoDataset(key);
    setPicking(false);
  };

  return (
    <div role="region" aria-label="範例資料提示" className="bg-amber-50 border-b border-amber-200 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <FlaskConical className="w-4 h-4 text-amber-600 shrink-0" aria-hidden />
        <p className="flex-1 min-w-48 text-sm text-amber-900">
          <span className="font-semibold">目前顯示的是範例資料</span>
          {persona && <span className="text-amber-700">（{persona.emoji} {persona.label}）</span>}
          <span className="hidden sm:inline text-amber-700">，數字都是假的，清除後就能開始填你自己的。</span>
        </p>
        <button
          onClick={() => setPicking(p => !p)}
          aria-expanded={picking}
          className="text-sm font-medium text-amber-800 underline underline-offset-2 hover:text-amber-950"
        >
          換個情境
        </button>
        <button
          onClick={() => setConfirmClear(true)}
          className="min-h-8 px-3 py-1 bg-amber-600 text-white text-sm font-semibold rounded-lg hover:bg-amber-700 transition-colors"
        >
          清除範例，開始填我的
        </button>
        {picking && (
          <div className="basis-full pb-1">
            <PersonaPicker size="sm" activeKey={persona?.key ?? null} onPick={pick} />
          </div>
        )}
      </div>
      {confirmClear && (
        <ClearDemoDialog
          demoCount={demo}
          ownCount={own}
          onConfirm={opts => { clearDemoData(opts); setConfirmClear(false); }}
          onCancel={() => setConfirmClear(false)}
        />
      )}
    </div>
  );
}
