"use client";

import { Eraser, X } from 'lucide-react';

/** 自己的資料裡還混著範例項目(例如當初從範例開始):提示可只移除範例項目 */
export function LeftoverDemoNotice({ count, onRemove, onDismiss }: {
  count: number;
  onRemove: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 sm:px-5">
      <Eraser className="h-5 w-5 shrink-0 text-amber-500" />
      <p className="min-w-0 flex-1 text-sm text-amber-900">
        你的資料裡還有 {count} 筆當初載入的範例項目，可以只移除它們，自己新增的會保留。
      </p>
      <button
        onClick={onRemove}
        className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
      >
        移除範例項目
      </button>
      <button onClick={onDismiss} aria-label="關閉提示" title="關閉提示" className="shrink-0 p-1 text-amber-500 hover:text-amber-700">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
