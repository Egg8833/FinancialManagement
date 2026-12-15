"use client";

import { useState, type FormEvent } from 'react';
import { Building2, CreditCard, Pencil, Trash2, Plus } from 'lucide-react';
import type { LiabilityItem } from '../types';
import { useToast } from '../context/ToastContext';
import { hasErrors, validateEntry } from '../lib/formValidation';
import { AmountInput } from './ui/AmountInput';
import { largeAmountConfirmText } from '../lib/amountUnit';
import { Field, focusFirstError, inputClass, FormActions } from './ui/Field';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

interface EditableLiabilityRowProps {
  item: LiabilityItem;
  onUpdate: (name: string, amount: number) => void;
  onDelete: () => void;
}

export function EditableLiabilityRow({ item, onUpdate, onDelete }: EditableLiabilityRowProps) {
  const mf = useMoneyFormat();
  const [isEditing, setIsEditing] = useState(false);
  const { toast } = useToast();

  if (isEditing) {
    return (
      <LiabilityForm
        label={`編輯「${item.name}」`}
        submitLabel="儲存"
        initial={{ name: item.name, amount: item.amount.toString() }}
        onSubmit={(name, amount) => { onUpdate(name, amount); setIsEditing(false); toast('已更新負債項目'); }}
        onCancel={() => setIsEditing(false)}
      />
    );
  }

  return (
    <div className="group relative flex items-center justify-between gap-3 p-4 rounded-xl border border-gray-100 bg-white hover:border-indigo-200 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <div className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center shadow-sm ${item.icon === 'building' ? 'bg-sky-100 text-sky-600' : 'bg-violet-100 text-violet-600'}`}>
          {item.icon === 'building' ? <Building2 className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h5 className="font-bold text-gray-900 text-sm">{item.name}</h5>
            {item.id.startsWith('auto-') && (
              <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-600 text-[10px] font-bold rounded" title="由其他頁的資料自動帶入">自動</span>
            )}
          </div>
          <p className="text-xs text-gray-500">{item.description}</p>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <div className="font-bold text-gray-900">{mf.dec(item.amount)}</div>

      {!item.id.startsWith('auto-') && (
        // 有滑鼠時浮在右上角(不佔位,金額才會對齊);觸控裝置直接排在金額右邊
        <div className="reveal-on-hover flex gap-0.5 -mr-2 hover-device:absolute hover-device:right-2 hover-device:-top-3 hover-device:mr-0 hover-device:p-1 hover-device:bg-white hover-device:shadow-sm hover-device:border hover-device:border-gray-100 hover-device:rounded-lg">
          <button aria-label="編輯負債" title="編輯負債" onClick={() => setIsEditing(true)} className="p-1 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
          <button aria-label="刪除負債" title="刪除負債" onClick={onDelete} className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      )}
      </div>
    </div>
  );
}

interface AddLiabilityRowProps {
  onAdd: (name: string, amount: number) => void;
}

export function AddLiabilityRow({ onAdd }: AddLiabilityRowProps) {
  const [isAdding, setIsAdding] = useState(false);
  const { toast } = useToast();

  if (!isAdding) {
    return (
      <button 
        onClick={() => setIsAdding(true)}
        className="w-full mt-2 py-3 flex items-center justify-center gap-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors border border-dashed border-indigo-200"
      >
        <Plus className="w-4 h-4" /> 新增負債項目
      </button>
    );
  }

  return (
    <LiabilityForm
      label="新增負債項目"
      submitLabel="新增"
      onSubmit={(name, amount) => { onAdd(name, amount); setIsAdding(false); toast(`已新增「${name}」`); }}
      onCancel={() => setIsAdding(false)}
    />
  );
}

/** 新增/編輯負債的表單 */
function LiabilityForm({ label, submitLabel, initial, onSubmit, onCancel }: {
  label: string;
  submitLabel: string;
  /** 有初始值時為編輯,允許把金額改成 0(已繳清) */
  initial?: { name: string; amount: string };
  onSubmit: (name: string, amount: number) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial?.amount ?? '');
  const [tried, setTried] = useState(false);
  const errors = validateEntry({ name, amount }, { allowZero: !!initial });
  const shown = tried ? errors : {};

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    if (hasErrors(errors)) { focusFirstError(e.currentTarget); return; }
    const confirmText = largeAmountConfirmText(Number(amount));
    if (confirmText && !window.confirm(confirmText)) return;
    onSubmit(name.trim(), Number(amount));
  };

  return (
    <form
      aria-label={label}
      noValidate
      onSubmit={submit}
      onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
      className="space-y-3 p-4 rounded-xl border border-indigo-200 bg-indigo-50"
    >
      <Field required label="負債名稱" error={shown.name}>
        <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="例：信用卡款" className={inputClass(shown.name)} autoFocus />
      </Field>
      <Field required label="金額" error={shown.amount}>
        <AmountInput scale="large" value={amount} onChange={setAmount} className={inputClass(shown.amount)} />
      </Field>
      <FormActions submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}

interface LiabilitiesCardProps {
  liabilities: LiabilityItem[];
  totalLiabilities: number;
  onUpdateLiability: (itemId: string, name: string, amount: number) => void;
  onDeleteLiability: (itemId: string) => void;
  onAddLiability: (name: string, amount: number) => void;
}

export function LiabilitiesCard({
  liabilities,
  totalLiabilities,
  onUpdateLiability,
  onDeleteLiability,
  onAddLiability
}: LiabilitiesCardProps) {
  const fmt = useMoneyFormat();
  return (
    <div className="bg-white rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 overflow-hidden">
      <div className="bg-slate-50 p-6 border-b border-gray-100">
        <p className="text-sm text-gray-500 mb-1">目前負債總額</p>
        <h4 className="text-3xl font-bold text-gray-900">{fmt.money(totalLiabilities)}</h4>
      </div>
      
      <div className="p-4 space-y-3">
        {liabilities.map((item) => (
          <EditableLiabilityRow 
            key={item.id} 
            item={item} 
            onUpdate={(name, amount) => onUpdateLiability(item.id, name, amount)}
            onDelete={() => onDeleteLiability(item.id)}
          />
        ))}
        
        <AddLiabilityRow onAdd={onAddLiability} />
      </div>
    </div>
  );
}
