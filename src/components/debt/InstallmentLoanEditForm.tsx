"use client";
import { useRef, useState } from 'react';
import { Check, X, Trash2 } from 'lucide-react';
import type { LoanItem } from '../../types';
import { AmountInput } from '../ui/AmountInput';
import { Field, focusFirstError, inputClass, primaryButton, secondaryButton } from '../ui/Field';
import { hasErrors, loanHint, validateLoan, type LoanDraft } from '../../lib/formValidation';

/** 以目前貸款資料建立表單初值(每次開啟編輯都重新建立,不會沿用記錄還款前的舊值) */
function toForm(loan: LoanItem): LoanDraft {
  return {
    name: loan.name,
    initialPrincipal: (loan.initialPrincipal ?? '').toString(),
    principal: loan.principal.toString(),
    rate: loan.interestRate.toString(),
    payment: loan.monthlyPayment.toString(),
    // 沒填過的繳款日存成 0,顯示為空白
    payDay: loan.paymentDay ? loan.paymentDay.toString() : '',
    remainPeriods: loan.remainingPeriods.toString(),
    totalPeriods: loan.originalPeriods.toString(),
  };
}

export function InstallmentLoanEditForm({ loan, onSave, onCancel, onDelete }: {
  loan: LoanItem;
  onSave: (patch: Partial<LoanItem>) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [d, setD] = useState(() => toForm(loan));
  const [nextDate, setNextDate] = useState(loan.nextPaymentDate ?? '');
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const set = (key: keyof LoanDraft, value: string) => setD(f => ({ ...f, [key]: value }));
  const errors = validateLoan(d, 'installment');
  const shown = showErrors ? errors : {};
  const hint = loanHint(d);

  const handleSave = () => {
    if (hasErrors(errors)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }
    onSave({
      name: d.name.trim(),
      principal: Number(d.principal) || 0,
      initialPrincipal: d.initialPrincipal ? Number(d.initialPrincipal) : undefined,
      interestRate: Number(d.rate) || 0,
      monthlyPayment: Number(d.payment) || 0,
      paymentDay: Number(d.payDay) || 0,
      remainingPeriods: Number(d.remainPeriods) || 0,
      originalPeriods: Number(d.totalPeriods) || 0,
      nextPaymentDate: nextDate || undefined,
    });
  };

  return (
    <div
      ref={formRef}
      onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
      className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5"
    >
      <div className="flex justify-between items-center mb-3">
        <span className="font-bold text-gray-800">{loan.name}（{loan.bank}）</span>
        <button aria-label="刪除貸款" title="刪除貸款" onClick={onDelete} className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Field label="名稱" error={shown.name}><input type="text" value={d.name} onChange={e => set('name', e.target.value)} className={inputClass(shown.name)} /></Field>
        <Field label="初始貸款金額（選填）" error={shown.initialPrincipal}><AmountInput scale="large" label="初始貸款金額" value={d.initialPrincipal} onChange={v => set('initialPrincipal', v)} className={inputClass(shown.initialPrincipal)} /></Field>
        <Field label="目前餘額" error={shown.principal}><AmountInput scale="large" label="目前餘額" value={d.principal} onChange={v => set('principal', v)} className={inputClass(shown.principal)} /></Field>
        <Field label="年利率 (%)" error={shown.rate}><input type="number" step="0.01" value={d.rate} onChange={e => set('rate', e.target.value)} className={inputClass(shown.rate)} /></Field>
        <Field label="每月還款額" error={shown.payment}><AmountInput label="每月還款額" value={d.payment} onChange={v => set('payment', v)} className={inputClass(shown.payment)} /></Field>
        <Field label="繳款日（每月幾號）" error={shown.payDay}><input type="number" min="1" max="31" value={d.payDay} onChange={e => set('payDay', e.target.value)} className={inputClass(shown.payDay)} /></Field>
        <Field label="剩餘期數" error={shown.remainPeriods}><input type="number" min="0" value={d.remainPeriods} onChange={e => set('remainPeriods', e.target.value)} className={inputClass(shown.remainPeriods)} /></Field>
        <Field label="總期數" error={shown.totalPeriods}><input type="number" min="0" value={d.totalPeriods} onChange={e => set('totalPeriods', e.target.value)} className={inputClass(shown.totalPeriods)} /></Field>
        <Field label="下次還款日"><input type="date" value={nextDate} onChange={e => setNextDate(e.target.value)} className={inputClass()} /></Field>
      </div>
      {hint && <p className="mt-3 text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">{hint}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={handleSave} className={primaryButton}><Check className="w-4 h-4" /> 儲存</button>
        <button onClick={onCancel} className={secondaryButton}><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}
