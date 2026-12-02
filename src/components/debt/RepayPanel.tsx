"use client";

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { localDateStr } from '../../lib/dateUtils';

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
  const [date, setDate] = useState(() => localDateStr());
  const [amount, setAmount] = useState('');
  const n = Number(amount);
  const partialOk = n > 0 && (maxAmount === undefined || n < maxAmount);

  return (
    <div className="px-5 py-4 bg-amber-50/60 border-b border-amber-100 flex flex-wrap items-end gap-3 text-sm">
      <div>
        <label className="block text-xs text-gray-500 mb-1">還款日</label>
        <input type="date" value={date} max={localDateStr()} onChange={e => setDate(e.target.value)}
          className="border rounded-lg p-2 text-sm bg-white" />
      </div>
      {allowPartial && onPartial && (
        <>
          <div>
            <label className="block text-xs text-gray-500 mb-1">還款金額</label>
            <input type="number" min="0" inputMode="decimal" placeholder={maxAmount ? `最多 ${Math.round(maxAmount).toLocaleString('en-US')}` : ''}
              value={amount} onChange={e => setAmount(e.target.value)}
              className="w-40 border rounded-lg p-2 text-sm bg-white" />
          </div>
          <button
            disabled={!partialOk || !date}
            onClick={() => onPartial(date, n)}
            className="px-3 py-2 rounded-lg bg-indigo-600 text-white disabled:opacity-40 flex items-center gap-1"
          >
            <Check className="w-4 h-4" /> 部分還款
          </button>
        </>
      )}
      <button
        disabled={!date}
        onClick={() => onClose(date)}
        className="px-3 py-2 rounded-lg bg-emerald-600 text-white disabled:opacity-40 flex items-center gap-1"
      >
        <Check className="w-4 h-4" /> 全部還清
      </button>
      <button onClick={onCancel} className="px-3 py-2 rounded-lg bg-gray-200 text-gray-700 flex items-center gap-1">
        <X className="w-4 h-4" /> 取消
      </button>
      <p className="w-full text-[11px] text-gray-500">
        還清後會移到下方「已還清」，不再計入目前負債與維持率；還清前付的利息仍會算進「年度借款成本」。
      </p>
    </div>
  );
}
