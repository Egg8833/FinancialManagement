"use client";
import { useState, memo } from 'react';
import { CreditCard, Pencil, Trash2, Check, X, HandCoins } from 'lucide-react';
import type { LoanItem } from '../../types';
import { useLoanContext } from '../../context/LoanContext';
import { useToast } from '../../context/ToastContext';
import { RepayPanel } from './RepayPanel';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { AmountInput } from '../ui/AmountInput';
import { Field, inputClass, primaryButton, secondaryButton } from '../ui/Field';
import { hasErrors, validateLoan } from '../../lib/formValidation';

export const RevolvingLoanCard = memo(function RevolvingLoanCard({ loan, onDelete, onUpdate }: {
  loan: LoanItem; onDelete: () => void; onUpdate: (d: Partial<LoanItem>) => void;
}) {
  const mf = useMoneyFormat();
  const [isEditing, setIsEditing] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const { closeLoanItem } = useLoanContext();
  const { toast } = useToast();
  const [ep, setEp] = useState(loan.principal.toString());
  const [er, setEr] = useState(loan.interestRate.toString());
  const [em, setEm] = useState(loan.monthlyPayment.toString());

  // 每次開始編輯都以目前資料為準(還款後再編輯不會沿用舊餘額)
  const startEdit = () => {
    setEp(loan.principal.toString());
    setEr(loan.interestRate.toString());
    setEm(loan.monthlyPayment.toString());
    setIsEditing(true);
  };

  const errors = validateLoan({ name: loan.name, principal: ep, initialPrincipal: '', rate: er, payment: em, payDay: '', remainPeriods: '', totalPeriods: '' }, 'revolving');

  const handleSave = () => {
    if (hasErrors(errors)) return;
    onUpdate({ principal: Number(ep) || 0, interestRate: Number(er) || 0, monthlyPayment: Number(em) || 0 });
    setIsEditing(false);
  };

  if (isEditing) return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="flex justify-between items-center mb-3">
        <span className="font-bold text-gray-800">{loan.name}（{loan.bank}）</span>
        <button aria-label="刪除貸款" title="刪除貸款" onClick={onDelete} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="目前借款餘額" error={errors.principal}><AmountInput scale="large" label="目前借款餘額" value={ep} onChange={setEp} className={inputClass(errors.principal)} /></Field>
        <Field label="年利率 (%)" error={errors.rate}><input type="number" step="0.01" value={er} onChange={e => setEr(e.target.value)} className={inputClass(errors.rate)} /></Field>
        <Field label="每月扣息" error={errors.payment}><AmountInput label="每月扣息" value={em} onChange={setEm} className={inputClass(errors.payment)} /></Field>
      </div>
      <div className="mt-4 flex gap-2">
        <button onClick={handleSave} className={primaryButton}><Check className="w-4 h-4" /> 儲存</button>
        <button onClick={() => setIsEditing(false)} className={secondaryButton}><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );

  return (
    <>
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center shrink-0">
          <CreditCard className="w-4 h-4" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-gray-900">{loan.name}</span>
            <span className="text-xs text-gray-400">{loan.bank}</span>
            <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-[10px] font-bold rounded-full">循環</span>
          </div>
          <div className="flex flex-wrap gap-3 mt-1.5 text-sm">
            <span className="text-gray-500">借款餘額 <b className="text-gray-900">{mf.dec(loan.principal)}</b></span>
            <span className="text-gray-500">利率 <b className="text-amber-600">{loan.interestRate}%</b></span>
            <span className="text-gray-500">每月扣息 <b className="text-rose-600">{mf.dec(loan.monthlyPayment)}</b></span>
          </div>
          <p className="mt-1 text-xs text-gray-400">循環利息，本金不自動調降。如有還本請點編輯手動修改餘額。</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 self-start lg:self-auto">
        <button onClick={() => setIsClosing(v => !v)} title="提前清償或已繳完,移到已還清" className="px-2.5 py-1.5 border border-emerald-200 text-emerald-700 rounded-lg text-sm hover:bg-emerald-50 flex items-center gap-1">
          <HandCoins className="w-3.5 h-3.5" /> 已還清
        </button>
        <button aria-label="編輯貸款" title="編輯貸款" onClick={startEdit} className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg">
          <Pencil className="w-4 h-4" />
        </button>
      </div>
    </div>
    {isClosing && (
      <div className="-mt-2 rounded-b-2xl overflow-hidden border border-t-0 border-gray-100">
        <RepayPanel
          allowPartial={false}
          onClose={date => {
            closeLoanItem(loan.id, date);
            setIsClosing(false);
            toast(`「${loan.name}」已還清，移到已還清清單`);
          }}
          onCancel={() => setIsClosing(false)}
        />
      </div>
    )}
    </>
  );
});
