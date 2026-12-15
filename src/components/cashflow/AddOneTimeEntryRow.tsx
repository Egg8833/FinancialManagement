"use client";
import type { AnnualEntryCategory } from '../../types';
import { EntryForm } from './EntryForm';
import { INCOME_ENTRY_CATS, EXPENSE_ENTRY_CATS } from './entryCategories';

interface Props {
  type: 'income' | 'expense';
  onConfirm: (name: string, amount: number, category: AnnualEntryCategory) => void;
  onCancel: () => void;
}

export function AddOneTimeEntryRow({ type, onConfirm, onCancel }: Props) {
  const cats = type === 'income' ? INCOME_ENTRY_CATS : EXPENSE_ENTRY_CATS;
  return (
    <EntryForm
      label={type === 'income' ? '新增一次性收入' : '新增一次性支出'}
      submitLabel="新增"
      categories={cats.map(c => ({ value: c.key, label: c.label }))}
      onSubmit={e => onConfirm(e.name, e.amount, e.category as AnnualEntryCategory)}
      onCancel={onCancel}
    />
  );
}
