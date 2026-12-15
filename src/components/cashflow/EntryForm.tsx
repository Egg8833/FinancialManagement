"use client";

import { useState, type FormEvent } from 'react';
import { AmountInput } from '../ui/AmountInput';
import { Field, focusFirstError, inputClass, FormActions } from '../ui/Field';
import { hasErrors, validateEntry } from '../../lib/formValidation';

interface Props {
  /** 表單名稱,例如「新增固定支出」(給螢幕報讀用) */
  label: string;
  submitLabel: string;
  initial?: { name: string; amount: string; category: string };
  /** 類別選項;空陣列時不顯示類別欄 */
  categories: { value: string; label: string }[];
  /** 修改既有項目時允許金額為 0(這個月沒有這筆) */
  allowZero?: boolean;
  onSubmit: (entry: { name: string; amount: number; category: string }) => void;
  onCancel: () => void;
}

/** 收支頁新增/編輯一筆項目的表單(固定收支與一次性收支共用) */
export function EntryForm({ label, submitLabel, initial, categories, allowZero, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial?.amount ?? '');
  const [category, setCategory] = useState(initial?.category ?? categories[0]?.value ?? '');
  const [tried, setTried] = useState(false);
  const errors = validateEntry({ name, amount }, { allowZero });
  const shown = tried ? errors : {};

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    if (hasErrors(errors)) { focusFirstError(e.currentTarget); return; }
    onSubmit({ name: name.trim(), amount: Number(amount), category });
  };

  return (
    <form
      aria-label={label}
      noValidate
      onSubmit={submit}
      onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
      className="p-4 bg-indigo-50 border-b border-indigo-100 space-y-3"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field required label="名稱" error={shown.name}>
          <input autoFocus type="text" placeholder="項目名稱" value={name} onChange={e => setName(e.target.value)} className={inputClass(shown.name)} />
        </Field>
        <Field required label="金額" error={shown.amount}>
          <AmountInput value={amount} onChange={setAmount} className={inputClass(shown.amount)} />
        </Field>
        {categories.length > 0 && (
          <Field label="類別">
            <select value={category} onChange={e => setCategory(e.target.value)} className={inputClass()}>
              {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
        )}
      </div>
      <FormActions submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}
