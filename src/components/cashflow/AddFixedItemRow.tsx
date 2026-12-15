"use client";
import { EntryForm } from './EntryForm';
import { customCategoryOptions } from './entryCategories';

interface Props {
  type: 'income' | 'expense';
  onConfirm: (name: string, amount: number, customCategory?: string) => void;
  onCancel: () => void;
  customCategories: string[];
}

export function AddFixedItemRow({ type, onConfirm, onCancel, customCategories }: Props) {
  return (
    <EntryForm
      label={type === 'income' ? '新增固定收入' : '新增固定支出'}
      submitLabel="新增"
      categories={type === 'expense' ? customCategoryOptions(customCategories) : []}
      onSubmit={e => onConfirm(e.name, e.amount, e.category || undefined)}
      onCancel={onCancel}
    />
  );
}
