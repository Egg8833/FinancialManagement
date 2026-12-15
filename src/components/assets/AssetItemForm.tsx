"use client";

import { useState, type FormEvent } from 'react';
import type { AssetCurrency } from '../../types';
import { hasErrors, validateEntry } from '../../lib/formValidation';
import { AmountInput } from '../ui/AmountInput';
import { largeAmountConfirmText } from '../../lib/amountUnit';
import { Field, focusFirstError, inputClass, FormActions } from '../ui/Field';
import { useBuildDraft, CurrencySelect, ApyInput, NO_RATE_MSG, type AssetDraft } from './assetForm';

/** 新增/編輯資產項目的表單(首頁各類別卡片共用) */
export function AssetItemForm({ label, submitLabel, initial, allowZero, onSubmit, onCancel }: {
  label: string;
  submitLabel: string;
  initial?: { name: string; currency: AssetCurrency; amount: string; apy: string };
  /** 編輯時允許把金額改成 0 */
  allowZero?: boolean;
  onSubmit: (draft: AssetDraft) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [currency, setCurrency] = useState<AssetCurrency>(initial?.currency ?? 'TWD');
  const [amount, setAmount] = useState(initial?.amount ?? '');
  const [apy, setApy] = useState(initial?.apy ?? '');
  const [tried, setTried] = useState(false);
  const buildDraft = useBuildDraft();
  const errors = validateEntry({ name, amount }, { allowZero });
  const noRate = buildDraft(name, currency, Number(amount) || 0, apy) === null;
  const shown = tried ? errors : {};

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    if (hasErrors(errors)) { focusFirstError(e.currentTarget); return; }
    const confirmText = largeAmountConfirmText(Number(amount));
    if (confirmText && !window.confirm(confirmText)) return;
    const draft = buildDraft(name.trim(), currency, Number(amount), apy);
    if (draft) onSubmit(draft);
  };

  return (
    <form
      aria-label={label}
      noValidate
      onSubmit={submit}
      onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
      className="my-2 -mx-2 p-3 space-y-3 rounded-lg bg-indigo-50"
    >
      <Field required label="名稱" error={shown.name}>
        <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="項目名稱" className={inputClass(shown.name)} autoFocus />
      </Field>
      <Field required label="金額" error={shown.amount}>
        <AmountInput scale="large" value={amount} onChange={setAmount} className={inputClass(shown.amount)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="幣別" error={noRate && NO_RATE_MSG}>
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
        <Field label="年利率 %（選填）">
          <ApyInput value={apy} onChange={setApy} />
        </Field>
      </div>
      <FormActions submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}
