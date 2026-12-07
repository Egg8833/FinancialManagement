"use client";

import { useState } from 'react';
import { Check } from 'lucide-react';
import type { InsurancePolicy, InsuranceType, PremiumFrequency } from '../../types';
import { INSURANCE_TYPE_LABELS, FREQUENCY_LABELS } from '../../lib/insurance';
import { AmountInput } from '../ui/AmountInput';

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
  const valid = !!d.name.trim() && Number(d.premium) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.startDate)
    && Number.isInteger(payYears) && payYears >= 0 && payYears <= 100;
  const input = 'w-full border rounded-lg p-2 text-sm';

  const submit = () => {
    if (!valid) return;
    onSubmit({
      name: d.name.trim(), insurer: d.insurer.trim(), type: d.type, insured: d.insured.trim() || undefined,
      premium: Number(d.premium), frequency: d.frequency, startDate: d.startDate, payYears,
      coverage: Number(d.coverage) || 0, cashValue: Number(d.cashValue) || undefined, notes: d.notes.trim() || undefined,
    });
  };

  return (
    <div className="rounded-2xl border p-5 bg-teal-50/50 border-teal-100">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        <div className="col-span-2"><label className="block text-xs text-gray-500 mb-1">保單名稱</label><input autoFocus type="text" value={d.name} onChange={e => set('name', e.target.value)} placeholder="例：新終身醫療" className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">保險公司</label><input type="text" value={d.insurer} onChange={e => set('insurer', e.target.value)} placeholder="國泰人壽" className={input} /></div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">保障類型</label>
          <select value={d.type} onChange={e => set('type', e.target.value as InsuranceType)} className={`${input} bg-white`}>
            {(Object.keys(INSURANCE_TYPE_LABELS) as InsuranceType[]).map(t => <option key={t} value={t}>{INSURANCE_TYPE_LABELS[t]}</option>)}
          </select>
        </div>
        <div><label className="block text-xs text-gray-500 mb-1">被保險人（選填）</label><input type="text" value={d.insured} onChange={e => set('insured', e.target.value)} placeholder="本人" className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">每期保費</label><AmountInput value={d.premium} onChange={v => set('premium', v)} className={`${input} text-right`} /></div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">繳費方式</label>
          <select value={d.frequency} onChange={e => set('frequency', e.target.value as PremiumFrequency)} className={`${input} bg-white`}>
            {(Object.keys(FREQUENCY_LABELS) as PremiumFrequency[]).map(fq => <option key={fq} value={fq}>{FREQUENCY_LABELS[fq]}</option>)}
          </select>
        </div>
        <div><label className="block text-xs text-gray-500 mb-1">契約生效日</label><input type="date" value={d.startDate} onChange={e => set('startDate', e.target.value)} className={`${input} text-gray-600`} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">繳費年期（0 = 終身繳）</label><input type="number" min={0} max={100} value={d.payYears} onChange={e => set('payYears', e.target.value)} className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">保額</label><AmountInput value={d.coverage} onChange={v => set('coverage', v)} className={`${input} text-right`} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">目前解約金（選填）</label><AmountInput value={d.cashValue} onChange={v => set('cashValue', v)} className={`${input} text-right`} /></div>
        <div className="col-span-2"><label className="block text-xs text-gray-500 mb-1">備註（選填）</label><input type="text" value={d.notes} onChange={e => set('notes', e.target.value)} placeholder="附約、理賠聯絡人等" className={input} /></div>
      </div>
      <p className="mt-2 text-xs text-gray-400">繳費日以契約生效日推算（例如 3/15 生效、季繳 → 每年 3/15、6/15、9/15、12/15）。</p>
      <div className="mt-4 flex gap-2">
        <button disabled={!valid} onClick={submit} className="px-4 py-2 text-white rounded-lg text-sm flex items-center gap-1 bg-teal-600 hover:bg-teal-700 disabled:opacity-40"><Check className="w-4 h-4" /> {submitLabel}</button>
        <button onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm">取消</button>
      </div>
    </div>
  );
}
