"use client";

import { useEffect, useState } from 'react';
import { useEscape } from '../../hooks/useEscape';
import { primaryButton, secondaryButton } from '../ui/Field';
import { createPortal } from 'react-dom';
import { Eraser } from 'lucide-react';
import { DEMO_PERSONAS, type DemoPersonaKey } from '../../lib/demoData';

/** 範例人設選擇按鈕群（歡迎視窗、範例橫幅、空狀態共用） */
export function PersonaPicker({
  onPick, activeKey, size = 'md',
}: {
  onPick: (key: DemoPersonaKey) => void;
  activeKey?: DemoPersonaKey | null;
  size?: 'sm' | 'md';
}) {
  if (size === 'sm') {
    return (
      <div className="flex flex-wrap gap-1.5">
        {DEMO_PERSONAS.map(p => (
          <button
            key={p.key}
            onClick={() => onPick(p.key)}
            disabled={p.key === activeKey}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              p.key === activeKey
                ? 'bg-amber-100 border-amber-300 text-amber-900 cursor-default'
                : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {p.emoji} {p.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {DEMO_PERSONAS.map(p => (
        <button
          key={p.key}
          onClick={() => onPick(p.key)}
          className="text-left p-3 rounded-xl border border-gray-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 transition-colors"
        >
          <span className="text-xl">{p.emoji}</span>
          <p className="text-sm font-bold text-gray-900 mt-1">{p.label}</p>
          <p className="text-xs text-gray-500 mt-0.5 leading-snug">{p.summary}</p>
        </button>
      ))}
    </div>
  );
}

/** 清除範例資料的確認視窗：可選擇保留常用資產類別，且不會清掉個人設定 */
export function ClearDemoDialog({
  demoCount, ownCount = 0, onConfirm, onCancel,
}: {
  /** 會被移除的範例項目筆數 */
  demoCount: number;
  /** 自己新增、會保留的筆數;有的話只移除範例項目(不提供「全部清空」) */
  ownCount?: number;
  onConfirm: (opts: { keepCategories: boolean }) => void;
  onCancel: () => void;
}) {
  const hasOwn = ownCount > 0;
  useEscape(onCancel);
  const [keepCategories, setKeepCategories] = useState(true);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const option = (value: boolean, title: string, desc: string) => (
    <label
      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
        keepCategories === value ? 'border-indigo-400 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'
      }`}
    >
      <input
        type="radio"
        name="clear-mode"
        checked={keepCategories === value}
        onChange={() => setKeepCategories(value)}
        className="mt-1 accent-indigo-600"
      />
      <span>
        <span className="block text-sm font-semibold text-gray-900">{title}</span>
        <span className="block text-xs text-gray-500 mt-0.5">{desc}</span>
      </span>
    </label>
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div
        className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md flex flex-col gap-4"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-demo-title"
      >
        <div className="flex items-center gap-3">
          <div className="bg-amber-50 p-2 rounded-lg"><Eraser className="w-5 h-5 text-amber-600" /></div>
          <h2 id="clear-demo-title" className="text-base font-bold text-gray-900">
            {hasOwn ? '移除範例項目' : '清除範例，開始輸入自己的資料'}
          </h2>
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          {hasOwn
            ? `會移除 ${demoCount} 筆範例項目（資產、負債、收支、股票、貸款、目標中當初載入的範例）。你自己新增的 ${ownCount} 筆資料、每日資產紀錄、姓名、信箱與匯率設定都會保留。`
            : `會移除 ${demoCount} 筆範例項目（資產、負債、收支、股票、貸款與目標）。你的姓名、信箱與匯率設定會保留。`}
        </p>
        {!hasOwn && (
          <div className="flex flex-col gap-2">
            {option(true, '保留常用資產類別（推薦）', '留下「流動資金／投資／固定資產／應收款」空白類別，直接填數字就好')}
            {option(false, '全部清空', '從完全空白開始，自己建立分類')}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onCancel} className={secondaryButton}>取消</button>
          <button
            onClick={() => onConfirm({ keepCategories: hasOwn || keepCategories })}
            className={primaryButton}
          >
            {hasOwn ? '移除範例項目' : '清除範例'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
