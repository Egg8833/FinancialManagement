"use client";

import { useState, type FormEvent } from 'react';
import { Plus, X, Trash2, RotateCcw, Pencil } from 'lucide-react';
import type { AnnualEntry } from '../../types';
import { isAutoEntry } from '../../lib/dividendIncome';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useEscape } from '../../hooks/useEscape';
import { hasErrors, validateEntry } from '../../lib/formValidation';
import { AmountInput } from '../ui/AmountInput';
import { Field, focusFirstError, inputClass, primaryButton } from '../ui/Field';

interface CellModalProps {
  year: number; month: number; label: string;
  entries: AnnualEntry[];
  onAdd: (name: string, amount: number) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function CellModal({ year, month, label, entries, onAdd, onDelete, onClose }: CellModalProps) {
  const m = useMoneyFormat();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [tried, setTried] = useState(false);
  const errors = validateEntry({ name, amount });
  const shown = tried ? errors : {};
  useEscape(onClose);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    if (hasErrors(errors)) { focusFirstError(e.currentTarget); return; }
    onAdd(name.trim(), Number(amount));
    setName(''); setAmount(''); setTried(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${year} 年 ${month} 月${label}`}
        className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 p-6"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-gray-400">{year} 年 {month} 月</p>
            <h3 className="font-bold text-gray-900">{label}</h3>
          </div>
          <button aria-label="關閉" title="關閉" onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg">
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </div>

        <div className="space-y-2 mb-4 max-h-52 overflow-y-auto">
          {entries.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-4">尚無記錄</p>
          )}
          {entries.map(e => (
            <div key={e.id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
              <span className="text-sm text-gray-700 flex-1 truncate">{e.name}</span>
              <span className="text-sm font-bold text-gray-900 shrink-0">
                {m.num(e.amount)}
              </span>
              {isAutoEntry(e) ? (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-600 shrink-0" title="依股票頁的股利紀錄自動計入">自動</span>
              ) : (
                <button
                  onClick={() => onDelete(e.id)}
                  className="p-0.5 text-gray-300 hover:text-rose-500 transition-colors shrink-0"
                  aria-label="刪除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form noValidate onSubmit={submit} className="space-y-3">
          <Field required label="名稱" error={shown.name}>
            <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="項目名稱" className={inputClass(shown.name)} autoFocus />
          </Field>
          <Field required label="金額" error={shown.amount}>
            <AmountInput value={amount} onChange={setAmount} className={inputClass(shown.amount)} />
          </Field>
          <button type="submit" className={`${primaryButton} w-full`}><Plus className="w-4 h-4" /> 新增</button>
        </form>

        {entries.length > 0 && (
          <p className="text-right text-xs text-gray-500 font-medium mt-3">
            小計{'　'}{m.num(entries.reduce((s, e) => s + e.amount, 0))}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── 可編輯固定金額格 ───────────────────────────────────────────────────────────

interface EditableFixedCellProps {
  defaultValue: number;
  override: number | undefined;
  onSave: (v: number) => void;
  onReset: () => void;
}

export function EditableFixedCell({ defaultValue, override, onSave, onReset }: EditableFixedCellProps) {
  const mf = useMoneyFormat();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const isOverridden = override !== undefined;
  const displayValue = isOverridden ? override : defaultValue;

  const commit = () => {
    const n = Number(draft);
    if (!isNaN(n) && n >= 0) onSave(n);
    setEditing(false);
  };

  if (editing) {
    return (
      <td className="px-2 py-1.5 text-right">
        <input
          type="number" inputMode="decimal"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
          className="w-24 text-sm text-right border border-indigo-300 rounded px-2 py-1 outline-none focus:border-indigo-500 bg-indigo-50"
          autoFocus
        />
      </td>
    );
  }

  return (
    <td className="px-3 py-2.5 text-right group/cell">
      <div className="flex items-center justify-end gap-1">
        {isOverridden && (
          <button
            onClick={onReset}
            title="還原預設值"
            className="reveal-on-hover p-0.5 text-gray-300 hover:text-rose-400"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
        <span
          onClick={() => { setDraft(displayValue.toString()); setEditing(true); }}
          className={`text-sm cursor-pointer flex items-center gap-1 ${
            isOverridden ? 'text-indigo-600 font-semibold' : 'text-gray-400'
          } hover:text-indigo-500 transition-colors`}
          title="點擊修改此月金額"
        >
          {mf.num(displayValue)}
          <Pencil className="w-2.5 h-2.5 reveal-on-hover" />
        </span>
        {isOverridden && (
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" title="已覆寫" />
        )}
      </div>
    </td>
  );
}

// ─── 可點擊一次性金額格 ─────────────────────────────────────────────────────────

export function ClickableCell({
  value, showValues, onClick,
}: { value: number; showValues: boolean; onClick: () => void }) {
  return (
    <td
      className="px-3 py-2.5 text-right cursor-pointer hover:bg-indigo-50 transition-colors group/cc"
      onClick={onClick}
    >
      <span className={`text-sm transition-colors group-hover/cc:text-indigo-600 ${value > 0 ? 'text-gray-800 font-medium' : 'text-gray-300'}`}>
        {showValues ? (value > 0 ? Math.round(value).toLocaleString('en-US') : '+ 新增') : (value > 0 ? '****' : '—')}
      </span>
    </td>
  );
}
