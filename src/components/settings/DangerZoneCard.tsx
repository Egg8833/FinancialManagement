"use client";

import { useState } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { useDataActions } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';

const CONFIRM_WORD = '刪除';

/**
 * 設定頁最底部的「危險區」:清除所有資料。
 * 要輸入「刪除」兩個字才能執行,避免誤按(原本在頭像選單裡、緊貼登入按鈕)。
 */
export function DangerZoneCard() {
  const { clearAllData } = useDataActions();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const ok = typed.trim() === CONFIRM_WORD;

  const run = () => {
    if (!ok) return;
    clearAllData();
    setOpen(false);
    setTyped('');
    toast('已清除所有資料');
  };

  return (
    <section id="danger-zone" aria-labelledby="danger-zone-title" className="bg-white rounded-2xl border border-rose-200 shadow-sm overflow-hidden scroll-mt-24">
      <div className="px-6 py-5 border-b border-rose-100 bg-rose-50/50">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-rose-600" />
          <h3 id="danger-zone-title" className="text-base font-bold text-rose-700">危險區</h3>
        </div>
        <p className="text-sm text-gray-600 mt-1">
          清除所有資產、負債、收支、持股與目標，<strong>無法復原</strong>。建議先在上方「下載備份」留一份。
        </p>
      </div>
      <div className="p-6">
        {!open ? (
          <button
            onClick={() => setOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-white text-rose-600 border border-rose-300 rounded-xl text-sm font-medium hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            清除所有資料…
          </button>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm text-gray-700">
              請輸入「<strong>{CONFIRM_WORD}</strong>」兩個字確認：
              <input
                autoFocus
                value={typed}
                onChange={e => setTyped(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') run(); if (e.key === 'Escape') { setOpen(false); setTyped(''); } }}
                className="mt-2 block w-full sm:w-48 border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-rose-500"
                aria-label={`輸入「${CONFIRM_WORD}」確認清除所有資料`}
              />
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => { setOpen(false); setTyped(''); }}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
              >
                取消
              </button>
              <button
                onClick={run}
                disabled={!ok}
                className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                永久清除所有資料
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
