"use client";
import { useRef, useState } from 'react';
import { Plus, Check } from 'lucide-react';
import type { LoanItem, LoanType } from '../../types';
import { SectionHeader } from './SectionHeader';
import { InstallmentLoanCard } from './InstallmentLoanCard';
import { RevolvingLoanCard } from './RevolvingLoanCard';
import { AmountInput } from '../ui/AmountInput';
import { Field, focusFirstError, inputClass, primaryButton, secondaryButton } from '../ui/Field';
import { useToast } from '../../context/ToastContext';
import { hasErrors, loanHint, validateLoan, type LoanDraft } from '../../lib/formValidation';

const EMPTY: LoanDraft = {
  name: '', principal: '', initialPrincipal: '', rate: '', payment: '', payDay: '', remainPeriods: '', totalPeriods: '',
};

export function LoanSection({ installmentLoans, revolvingLoans, onRecord, onDelete, onUpdate, onAdd }: {
  installmentLoans: LoanItem[];
  revolvingLoans: LoanItem[];
  onRecord: (id: string) => void;
  onDelete: (id: string, name: string) => void;
  onUpdate: (id: string, data: Partial<LoanItem>) => void;
  onAdd: (loan: Omit<LoanItem, 'id'>) => void;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [newLoanType, setNewLoanType] = useState<LoanType>('installment');
  const [bank, setBank] = useState('');
  const [nextPayDate, setNextPayDate] = useState('');
  const [d, setD] = useState<LoanDraft>(EMPTY);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const set = (k: keyof LoanDraft, v: string) => setD(prev => ({ ...prev, [k]: v }));

  const errors = validateLoan(d, newLoanType);
  const shown = showErrors ? errors : {};
  const hint = loanHint(d);

  const resetForm = () => {
    setD(EMPTY); setBank(''); setNextPayDate(''); setNewLoanType('installment'); setShowErrors(false);
  };

  const handleAdd = () => {
    if (hasErrors(errors)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }
    const rp = Number(d.remainPeriods) || 0;
    onAdd({
      name: d.name.trim(), bank: bank.trim() || '未知銀行',
      principal: Number(d.principal),
      initialPrincipal: d.initialPrincipal ? Number(d.initialPrincipal) : undefined,
      interestRate: Number(d.rate) || 0,
      monthlyPayment: Number(d.payment) || 0,
      paymentDay: Number(d.payDay) || 0,
      remainingPeriods: rp,
      loanType: newLoanType,
      originalPeriods: Number(d.totalPeriods) || rp,
      nextPaymentDate: nextPayDate || undefined,
    });
    toast(`已新增貸款「${d.name.trim()}」`);
    resetForm();
    setIsAdding(false);
  };

  return (
    <div>
      <SectionHeader title="貸款" color="bg-rose-500">
        <button onClick={() => setIsAdding(v => !v)} className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 rounded-lg text-xs font-medium hover:bg-rose-100 transition-colors">
          <Plus className="w-3.5 h-3.5" /> 新增貸款
        </button>
      </SectionHeader>

      {isAdding && (
        <div ref={formRef} className="mb-4 bg-rose-50/60 rounded-2xl border border-rose-100 p-4 sm:p-5">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-sm font-medium text-gray-700">類型：</span>
            <div className="flex rounded-lg overflow-hidden border border-rose-200 text-xs font-medium">
              <button onClick={() => setNewLoanType('installment')} className={`px-3 py-1.5 ${newLoanType === 'installment' ? 'bg-rose-500 text-white' : 'bg-white text-gray-600 hover:bg-rose-50'}`}>分期還款</button>
              <button onClick={() => setNewLoanType('revolving')} className={`px-3 py-1.5 ${newLoanType === 'revolving' ? 'bg-rose-500 text-white' : 'bg-white text-gray-600 hover:bg-rose-50'}`}>循環借款</button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Field label="名稱" error={shown.name}><input autoFocus type="text" value={d.name} onChange={e => set('name', e.target.value)} placeholder="如：房貸、車貸、信貸" className={inputClass(shown.name)} /></Field>
            <Field label="銀行（選填）"><input type="text" value={bank} onChange={e => setBank(e.target.value)} placeholder="樂天" className={inputClass()} /></Field>
            <Field label="初始貸款金額（選填）" error={shown.initialPrincipal}><AmountInput scale="large" label="初始貸款金額" value={d.initialPrincipal} onChange={v => set('initialPrincipal', v)} className={inputClass(shown.initialPrincipal)} /></Field>
            <Field label="目前餘額" error={shown.principal}><AmountInput scale="large" label="目前餘額" value={d.principal} onChange={v => set('principal', v)} className={inputClass(shown.principal)} /></Field>
            <Field label="年利率 (%)" error={shown.rate}><input type="number" step="0.01" value={d.rate} onChange={e => set('rate', e.target.value)} placeholder="2.08" className={inputClass(shown.rate)} /></Field>
            <Field label={newLoanType === 'installment' ? '每月還款額' : '每月利息'} error={shown.payment}><AmountInput label={newLoanType === 'installment' ? '每月還款額' : '每月利息'} value={d.payment} onChange={v => set('payment', v)} className={inputClass(shown.payment)} /></Field>
            {newLoanType === 'installment' && <>
              <Field label="繳款日（每月幾號）" error={shown.payDay}><input type="number" value={d.payDay} onChange={e => set('payDay', e.target.value)} placeholder="11" min="1" max="31" className={inputClass(shown.payDay)} /></Field>
              <Field label="剩餘期數" error={shown.remainPeriods}><input type="number" min="0" value={d.remainPeriods} onChange={e => set('remainPeriods', e.target.value)} placeholder="68" className={inputClass(shown.remainPeriods)} /></Field>
              <Field label="總期數" error={shown.totalPeriods}><input type="number" min="0" value={d.totalPeriods} onChange={e => set('totalPeriods', e.target.value)} placeholder="84" className={inputClass(shown.totalPeriods)} /></Field>
              <Field label="下次還款日（選填）"><input type="date" value={nextPayDate} onChange={e => setNextPayDate(e.target.value)} className={inputClass()} /></Field>
            </>}
          </div>
          {hint && <p className="mt-3 text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">{hint}</p>}
          <div className="mt-4 flex gap-2">
            <button onClick={handleAdd} className={primaryButton}><Check className="w-4 h-4" /> 確認新增</button>
            <button onClick={() => { resetForm(); setIsAdding(false); }} className={secondaryButton}>取消</button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {installmentLoans.map(l => (
          <InstallmentLoanCard key={l.id} loan={l} onRecord={() => onRecord(l.id)} onDelete={() => onDelete(l.id, `${l.name}（${l.bank}）`)} onUpdate={data => onUpdate(l.id, data)} />
        ))}
        {revolvingLoans.map(l => (
          <RevolvingLoanCard key={l.id} loan={l} onDelete={() => onDelete(l.id, `${l.name}（${l.bank}）`)} onUpdate={data => onUpdate(l.id, data)} />
        ))}
        {installmentLoans.length === 0 && revolvingLoans.length === 0 && !isAdding && (
          <div className="py-8 text-center text-gray-400 text-sm bg-white rounded-2xl border border-dashed border-gray-200">尚無貸款項目</div>
        )}
      </div>
    </div>
  );
}
