"use client";

import { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { InsurancePolicy, InsuranceType, PremiumFrequency } from '../../types';
import { INSURANCE_TYPE_LABELS, FREQUENCY_LABELS } from '../../lib/insurance';
import { AmountInput } from '../ui/AmountInput';
import { Field, focusFirstError, inputClass, primaryButton, secondaryButton } from '../ui/Field';

export type PolicyInput = Omit<InsurancePolicy, 'id'>;

type Draft = {
  name: string; insurer: string; type: InsuranceType; insured: string;
  premium: string; frequency: PremiumFrequency; startDate: string; payYears: string;
  coverage: string; cashValue: string; notes: string;
};

const toDraft = (p?: InsurancePolicy): Draft => ({
  name: p?.name ?? '', insurer: p?.insurer ?? '', type: p?.type ?? 'medical', insured: p?.insured ?? '',
  premium: p?.premium ? String(p.premium) : '', frequency: p?.frequency ?? 'annual',
  startDate: p?.startDate ?? '', payYears: p ? String(p.payYears) : '20',
  coverage: p?.coverage ? String(p.coverage) : '', cashValue: p?.cashValue ? String(p.cashValue) : '', notes: p?.notes ?? '',
});

export function PolicyForm({ initial, onSubmit, onCancel, submitLabel }: {
  initial?: InsurancePolicy;
  onSubmit: (p: PolicyInput) => void;
  onCancel: () => void;
  submitLabel: string;
}) {
  const [d, setD] = useState<Draft>(() => toDraft(initial));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(prev => ({ ...prev, [k]: v }));
  const payYears = Number(d.payYears);
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const errors = {
    name: !d.name.trim() && '請填寫保單名稱',
    premium: !(Number(d.premium) > 0) && '請填寫保費',
    startDate: !/^\d{4}-\d{2}-\d{2}$/.test(d.startDate) && '請選擇契約生效日',
    payYears: !(d.payYears.trim() && Number.isInteger(payYears) && payYears >= 0 && payYears <= 100) && '請填 0 到 100',
  };
  const shown: Partial<typeof errors> = showErrors ? errors : {};
  const input = inputClass();

  const submit = () => {
    if (Object.values(errors).some(Boolean)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }
    onSubmit({
      name: d.name.trim(), insurer: d.insurer.trim(), type: d.type, insured: d.insured.trim() || undefined,
      premium: Number(d.premium), frequency: d.frequency, startDate: d.startDate, payYears,
      coverage: Number(d.coverage) || 0, cashValue: Number(d.cashValue) || undefined, notes: d.notes.trim() || undefined,
    });
  };

  return (
    <div ref={formRef} className="rounded-2xl border p-4 sm:p-5 bg-teal-50/50 border-teal-100">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        <Field label="保單名稱" error={shown.name} className="col-span-2"><input autoFocus type="text" value={d.name} onChange={e => set('name', e.target.value)} placeholder="例：新終身醫療" className={inputClass(shown.name)} /></Field>
        <Field label="保險公司"><input type="text" value={d.insurer} onChange={e => set('insurer', e.target.value)} placeholder="國泰人壽" className={input} /></Field>
        <Field label="保障類型">
          <select value={d.type} onChange={e => set('type', e.target.value as InsuranceType)} className={input}>
            {(Object.keys(INSURANCE_TYPE_LABELS) as InsuranceType[]).map(t => <option key={t} value={t}>{INSURANCE_TYPE_LABELS[t]}</option>)}
          </select>
        </Field>
        <Field label="被保險人（選填）"><input type="text" value={d.insured} onChange={e => set('insured', e.target.value)} placeholder="本人" className={input} /></Field>
        <Field label="每期保費" error={shown.premium}><AmountInput label="每期保費" value={d.premium} onChange={v => set('premium', v)} className={inputClass(shown.premium)} /></Field>
        <Field label="繳費方式">
          <select value={d.frequency} onChange={e => set('frequency', e.target.value as PremiumFrequency)} className={input}>
            {(Object.keys(FREQUENCY_LABELS) as PremiumFrequency[]).map(fq => <option key={fq} value={fq}>{FREQUENCY_LABELS[fq]}</option>)}
          </select>
        </Field>
        <Field label="契約生效日" error={shown.startDate}><input type="date" value={d.startDate} onChange={e => set('startDate', e.target.value)} className={inputClass(shown.startDate)} /></Field>
        <Field label="繳費年期（0 = 終身繳）" error={shown.payYears}><input type="number" min={0} max={100} value={d.payYears} onChange={e => set('payYears', e.target.value)} className={inputClass(shown.payYears)} /></Field>
        <Field label="保額"><AmountInput scale="large" label="保額" value={d.coverage} onChange={v => set('coverage', v)} className={input} /></Field>
        <Field label="目前解約金（選填）"><AmountInput scale="large" label="目前解約金" value={d.cashValue} onChange={v => set('cashValue', v)} className={input} /></Field>
        <Field label="備註（選填）" className="col-span-2"><input type="text" value={d.notes} onChange={e => set('notes', e.target.value)} placeholder="附約、理賠聯絡人等" className={input} /></Field>
      </div>
      <p className="mt-2 text-xs text-gray-400">繳費日以契約生效日推算（例如 3/15 生效、季繳 → 每年 3/15、6/15、9/15、12/15）。</p>
      <div className="mt-4 flex gap-2">
        <button onClick={submit} className={primaryButton}><Check className="w-4 h-4" /> {submitLabel}</button>
        <button onClick={onCancel} className={secondaryButton}>取消</button>
      </div>
    </div>
  );
}
