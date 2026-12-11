"use client";
import { useState } from 'react';
import { Check, X, ShieldCheck } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { AmountInput } from '../ui/AmountInput';
import { inputClass } from '../ui/Field';

export function QuotaBar({ limit, setLimit, totalBorrow }: {
  limit: number;
  setLimit: (v: number) => void;
  totalBorrow: number;
}) {
  const { showValues } = useSettingsContext();
  const [isEditing, setIsEditing] = useState(false);
  const [input, setInput] = useState('');
  const save = () => { setLimit(Number(input) || 0); setIsEditing(false); };
  const available = limit - totalBorrow;
  const availableWan = (Math.abs(available) / 10000).toLocaleString('zh-TW', { maximumFractionDigits: 1 });
  const limitWan = (limit / 10000).toLocaleString('zh-TW', { maximumFractionDigits: 1 });

  return (
    <div className="bg-indigo-50 border border-indigo-100 rounded-xl px-5 py-3 flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-2 text-indigo-600">
        <ShieldCheck className="w-4 h-4" />
        <span className="text-sm font-medium">剩餘可借款額度</span>
        {limit > 0 && (
          <span className={`text-lg font-bold ${available < 0 ? 'text-rose-600' : 'text-indigo-700'}`}>
            {showValues ? `${available < 0 ? '−' : ''}${availableWan} 萬` : '****'}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm text-indigo-500">
        <span>總額度：</span>
        {isEditing ? (
          <>
            <div className="w-40"><AmountInput scale="large" label="總額度" value={input} onChange={setInput} onEnter={save} onEscape={() => setIsEditing(false)} autoFocus className={inputClass()} /></div>
            <button aria-label="儲存額度" title="儲存額度" onClick={save} className="p-2 text-indigo-600">
              <Check className="w-4 h-4" />
            </button>
            <button aria-label="取消" title="取消" onClick={() => setIsEditing(false)} className="p-2 text-gray-400">
              <X className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            onClick={() => { setInput(limit > 0 ? String(limit) : ''); setIsEditing(true); }}
            className="font-bold text-indigo-700 hover:underline"
          >
            {limit > 0 ? `${limitWan} 萬` : '點擊設定'}
          </button>
        )}
      </div>
    </div>
  );
}
