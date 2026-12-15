"use client";

import { useState } from 'react';
import { localDateStr } from '../../lib/dateUtils';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { AmountInput } from '../ui/AmountInput';
import { Field, inputClass, primaryButton, secondaryButton } from '../ui/Field';

/**
 * 還款表單:部分還款(可選)與全部還清。
 * 還清後該筆移到「已還清」,不再計入目前負債,但還清前的利息仍計入年度借款成本。
 */
export function RepayPanel({ maxAmount, allowPartial = true, onPartial, onClose, onCancel }: {
  /** 目前剩餘本金(部分還款上限) */
  maxAmount?: number;
  allowPartial?: boolean;
  onPartial?: (date: string, amount: number) => void;
  onClose: (date: string) => void;
  onCancel: () => void;
}) {
  const f = useMoneyFormat();
  const [date, setDate] = useState(() => localDateStr());
  const [amount, setAmount] = useState('');
  const n = Number(amount);
  const partialOk = n > 0 && (maxAmount === undefined || n < maxAmount);
  const error = amount !== '' && !partialOk && (n > 0 ? '已達或超過剩餘本金，請改按「全部還清」' : '金額要大於 0');

  return (
    <div className="px-5 py-4 bg-amber-50/60 border-b border-amber-100 space-y-3 text-sm" onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
        <Field label="還款日">
          <input type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)} className={inputClass()} />
        </Field>
        {allowPartial && onPartial && (
          <Field
            label="部分還款金額"
            error={error}
            hint={maxAmount ? `剩餘本金 ${f.num(maxAmount)} 元` : undefined}
          >
            <AmountInput scale="large" label="部分還款金額" value={amount} onChange={setAmount} className={inputClass(error)} />
          </Field>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2 max-w-xl">
        <button type="button" onClick={onCancel} className={secondaryButton}>取消</button>
        {allowPartial && onPartial && (
          <button type="button" disabled={!partialOk || !date} onClick={() => onPartial(date, n)} className={primaryButton}>
            部分還款
          </button>
        )}
        <button type="button" disabled={!date} onClick={() => onClose(date)} className="inline-flex items-center justify-center min-h-10 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-40">
          全部還清
        </button>
      </div>
      <p className="text-xs text-gray-500">
        還清後會移到下方「已還清」，不再計入目前負債與維持率；還清前付的利息仍會算進「年度借款成本」。
      </p>
    </div>
  );
}
