"use client";
import { useState, memo, type KeyboardEvent } from 'react';
import { Pencil, Trash2, Check, X } from 'lucide-react';
import type { CashFlowItem } from '../../types';
import { getCategoryColor } from '../../lib/categoryUtils';
import { useToast } from '../../context/ToastContext';
import { AmountInput } from '../ui/AmountInput';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

interface Props {
  item: CashFlowItem;
  type: 'income' | 'expense';
  onUpdate: (name: string, amount: number, customCategory?: string) => void;
  onDelete: () => void;
  customCategories: string[];
}

export const CashFlowRow = memo(function CashFlowRow({ item, type, onUpdate, onDelete, customCategories }: Props) {
  const mf = useMoneyFormat();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState(item.amount.toString());
  const [customCategory, setCustomCategory] = useState<string | undefined>(item.customCategory);
  const { toast } = useToast();

  // 每次開始編輯都以目前的值為準(取消後再編輯不會殘留上次未儲存的內容)
  const startEdit = () => {
    setName(item.name);
    setAmount(item.amount.toString());
    setCustomCategory(item.customCategory);
    setIsEditing(true);
  };

  const handleSave = () => {
    onUpdate(name.trim() || item.name, Number(amount) || 0, customCategory);
    setIsEditing(false);
    toast('已更新項目');
  };
  const handleCancel = () => setIsEditing(false);
  const onKeys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') handleSave();
    else if (e.key === 'Escape') handleCancel();
  };

  const handleDelete = () => {
    onDelete();
  };

  if (isEditing) {
    return (
      <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={onKeys}
            autoFocus
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-indigo-400 bg-white"
            placeholder="項目名稱"
          />
          <AmountInput
            value={amount}
            onChange={setAmount}
            onEnter={handleSave}
            onEscape={handleCancel}
            floatingHint
            className="w-32 border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-right outline-none focus:border-indigo-400 bg-white"
          />
          {type === 'expense' && customCategories.length > 0 && (
            <select
              value={customCategory ?? ''}
              onChange={e => setCustomCategory(e.target.value || undefined)}
              className="shrink-0 text-xs border border-gray-200 rounded-lg px-2 py-1.5 outline-none focus:border-indigo-400 bg-white text-gray-600"
            >
              <option value="">不分類</option>
              {customCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          )}
          <button onClick={handleSave} aria-label="儲存" title="儲存(Enter)" className="p-1.5 text-indigo-600 hover:text-indigo-800 shrink-0">
            <Check className="w-4 h-4" />
          </button>
          <button onClick={handleCancel} aria-label="取消" title="取消(Esc)" className="p-1.5 text-gray-400 hover:text-gray-600 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-3 hover:bg-gray-50 group transition-colors">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-sm font-medium text-gray-800 truncate">{item.name}</span>
          {item.customCategory && (
            <span
              className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold"
              style={{
                backgroundColor: `${getCategoryColor(item.customCategory, customCategories)}20`,
                color: getCategoryColor(item.customCategory, customCategories),
              }}
            >
              {item.customCategory}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-bold text-sm tabular-nums text-gray-900">
            {mf.dec(item.amount)}
          </span>
          <div className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 flex gap-0.5 transition-opacity">
            <button
              onClick={startEdit}
              aria-label={`編輯「${item.name}」`}
              className="p-1.5 rounded text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleDelete}
              aria-label={`刪除「${item.name}」`}
              className="p-1.5 rounded text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
