"use client";
import { useState, memo } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { CashFlowItem } from '../../types';
import { getCategoryColor } from '../../lib/categoryUtils';
import { useToast } from '../../context/ToastContext';
import { EntryForm } from './EntryForm';
import { customCategoryOptions } from './entryCategories';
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
  const { toast } = useToast();

  if (isEditing) {
    // 每次開啟都重新掛載,以目前的值為準(取消後再編輯不會殘留上次未儲存的內容)
    return (
      <EntryForm
        label={`編輯「${item.name}」`}
        submitLabel="儲存"
        initial={{ name: item.name, amount: item.amount.toString(), category: item.customCategory ?? '' }}
        categories={type === 'expense' ? customCategoryOptions(customCategories) : []}
        allowZero
        onSubmit={e => {
          onUpdate(e.name, e.amount, e.category || undefined);
          setIsEditing(false);
          toast('已更新項目');
        }}
        onCancel={() => setIsEditing(false)}
      />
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
          <div className="reveal-on-hover flex gap-0.5">
            <button
              onClick={() => setIsEditing(true)}
              aria-label={`編輯「${item.name}」`}
              className="p-1.5 rounded text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onDelete}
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
