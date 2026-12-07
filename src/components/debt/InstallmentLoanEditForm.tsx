"use client";
import { useState } from 'react';
import { Check, X, Trash2 } from 'lucide-react';
import type { LoanItem } from '../../types';

type Field = 'initialPrincipal' | 'principal' | 'interestRate' | 'monthlyPayment' | 'paymentDay'
  | 'remainingPeriods' | 'originalPeriods' | 'nextPaymentDate';

const FIELDS: { key: Field; label: string; type?: 'date'; step?: string; min?: string; max?: string; placeholder?: string }[] = [
  { key: 'initialPrincipal', label: '初始貸款金額', placeholder: '選填' },
  { key: 'principal', label: '目前餘額' },
  { key: 'interestRate', label: '年利率 (%)', step: '0.01' },
  { key: 'monthlyPayment', label: '月還款額' },
  { key: 'paymentDay', label: '繳款日（幾號）', min: '1', max: '31' },
  { key: 'remainingPeriods', label: '剩餘期數' },
  { key: 'originalPeriods', label: '初始總期數' },
  { key: 'nextPaymentDate', label: '下次還款日', type: 'date' },
];

/** 以目前貸款資料建立表單初值(每次開啟編輯都重新建立,不會沿用記錄還款前的舊值) */
function toForm(loan: LoanItem): Record<Field, string> {
  return {
    initialPrincipal: (loan.initialPrincipal ?? '').toString(),
    principal: loan.principal.toString(),
    interestRate: loan.interestRate.toString(),
    monthlyPayment: loan.monthlyPayment.toString(),
    paymentDay: loan.paymentDay.toString(),
    remainingPeriods: loan.remainingPeriods.toString(),
    originalPeriods: loan.originalPeriods.toString(),
    nextPaymentDate: loan.nextPaymentDate ?? '',
  };
}

export function InstallmentLoanEditForm({ loan, onSave, onCancel, onDelete }: {
  loan: LoanItem;
  onSave: (patch: Partial<LoanItem>) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [form, setForm] = useState(() => toForm(loan));
  const set = (key: Field, value: string) => setForm(f => ({ ...f, [key]: value }));

  const handleSave = () => onSave({
    principal: Number(form.principal) || 0,
    initialPrincipal: form.initialPrincipal ? Number(form.initialPrincipal) : undefined,
    interestRate: Number(form.interestRate) || 0,
    monthlyPayment: Number(form.monthlyPayment) || 0,
    paymentDay: Number(form.paymentDay) || 0,
    remainingPeriods: Number(form.remainingPeriods) || 0,
    originalPeriods: Number(form.originalPeriods) || 0,
    nextPaymentDate: form.nextPaymentDate || undefined,
  });

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="flex justify-between items-center mb-3">
        <span className="font-bold text-gray-800">{loan.name}（{loan.bank}）</span>
        <button aria-label="刪除貸款" title="刪除貸款" onClick={onDelete} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {FIELDS.map(f => (
          <div key={f.key}>
            <label htmlFor={`loan-${loan.id}-${f.key}`} className="block text-xs text-gray-500 mb-1">{f.label}</label>
            <input
              id={`loan-${loan.id}-${f.key}`}
              type={f.type ?? 'number'}
              step={f.step} min={f.min} max={f.max} placeholder={f.placeholder}
              value={form[f.key]}
              onChange={e => set(f.key, e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
              className={`w-full border rounded-lg p-2 text-sm ${f.type === 'date' ? 'text-gray-600' : ''}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <button onClick={handleSave} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 flex items-center gap-1"><Check className="w-4 h-4" /> 儲存</button>
        <button onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm flex items-center gap-1"><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}
