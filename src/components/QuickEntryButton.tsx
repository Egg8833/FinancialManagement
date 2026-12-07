"use client";

import { useEffect, useState } from 'react';
import { Plus, X, Check } from 'lucide-react';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useToast } from '../context/ToastContext';
import { AmountInput } from './ui/AmountInput';
import { INCOME_ENTRY_CATS, EXPENSE_ENTRY_CATS } from './cashflow/entryCategories';
import type { AnnualEntryCategory } from '../types';

/**
 * 手機右下角「記一筆」:不用進收支頁,直接新增本月一次性收支(臨時花費、獎金等)。
 * 桌機不顯示(收支頁本身就很好操作)。
 */
export function QuickEntryButton() {
  const [open, setOpen] = useState(false);
  const hidden = useHideOnScrollDown();
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="記一筆"
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? -1 : undefined}
        className={`md:hidden no-print fixed right-4 bottom-20 z-40 w-12 h-12 rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-300/50 flex items-center justify-center active:scale-95 transition-all duration-200 ${
          hidden ? 'translate-y-24 opacity-0 pointer-events-none' : ''
        }`}
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <Plus className="w-6 h-6" />
      </button>
      {open && <QuickEntryDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** 往下捲動(閱讀內容)時收起,往上捲動或回到頂端時再出現,避免浮動按鈕擋住內容 */
function useHideOnScrollDown(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80) setHidden(false);
      else if (y > lastY + 8) setHidden(true);
      else if (y < lastY - 8) setHidden(false);
      else return;
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return hidden;
}

function QuickEntryDialog({ onClose }: { onClose: () => void }) {
  const { setAnnualEntries } = useCashFlowContext();
  const { toast, undoToast } = useToast();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState<AnnualEntryCategory>('one_time_expense');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const cats = type === 'expense' ? EXPENSE_ENTRY_CATS : INCOME_ENTRY_CATS;

  const switchType = (t: 'expense' | 'income') => {
    setType(t);
    setCategory(t === 'expense' ? 'one_time_expense' : 'other_income');
  };

  const save = () => {
    const value = Number(amount);
    if (!(value > 0)) { toast('請輸入金額', 'error'); return; }
    const label = cats.find(c => c.key === category)?.label ?? '';
    const now = new Date();
    const id = `quick-${Date.now()}`;
    setAnnualEntries(prev => [...prev, {
      id, year: now.getFullYear(), month: now.getMonth() + 1,
      name: name.trim() || label, amount: value, category,
    }]);
    undoToast(`已記下${type === 'expense' ? '支出' : '收入'}「${name.trim() || label}」`,
      () => setAnnualEntries(prev => prev.filter(e => e.id !== id)));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-end md:items-center justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="記一筆"
        className="w-full md:max-w-sm bg-white rounded-t-2xl md:rounded-2xl p-5 space-y-4"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-gray-900">記一筆（本月）</h2>
          <button onClick={onClose} aria-label="關閉" className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-xl">
          {(['expense', 'income'] as const).map(t => (
            <button
              key={t}
              onClick={() => switchType(t)}
              className={`py-1.5 rounded-lg text-sm font-medium transition-colors ${type === t ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}
            >
              {t === 'expense' ? '支出' : '收入'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {cats.map(c => (
            <button
              key={c.key}
              onClick={() => setCategory(c.key)}
              className={`px-3 py-1 rounded-full text-xs border transition-colors ${category === c.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <label className="block text-xs text-gray-500">
          金額
          <AmountInput value={amount} onChange={setAmount} onEnter={save} autoFocus className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-base text-right outline-none focus:border-indigo-400" />
        </label>
        <label className="block text-xs text-gray-500">
          說明（選填）
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); }}
            placeholder={type === 'expense' ? '例：朋友婚禮紅包' : '例：年終獎金'}
            className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400"
          />
        </label>

        <button onClick={save} className="w-full flex items-center justify-center gap-1.5 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700">
          <Check className="w-4 h-4" /> 記下
        </button>
        <p className="text-[11px] text-gray-400 text-center">記在收支頁的「本月一次性項目」，可在那裡修改或刪除。</p>
      </div>
    </div>
  );
}
