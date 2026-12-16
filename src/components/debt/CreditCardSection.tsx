"use client";

import { useMemo, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, CreditCard as CardIcon, CheckCircle2 } from 'lucide-react';
import type { CreditCard, LiabilityItem } from '../../types';
import { useAssetContext } from '../../context/AssetContext';
import { useBillsContext } from '../../context/BillsContext';
import { useToast } from '../../context/ToastContext';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useEmailEnabled } from '../../hooks/useEmailEnabled';
import { cardDueStatus, type CardDueStatus } from '../../lib/creditCard';
import { localDateStr } from '../../lib/dateUtils';
import { removeById, restoreInto } from '../../lib/undo';
import { AmountInput } from '../ui/AmountInput';
import { addButton, Field, focusFirstError, inputClass, FormActions } from '../ui/Field';
import { SectionHeader } from './SectionHeader';

type Draft = {
  name: string; bank: string; statementDay: string; dueDay: string; billAmount: string; autopay: boolean; creditLimit: string;
  /** 本期未繳金額同步到總覽的「負債明細」(計入淨資產) */
  countAsDebt: boolean;
};

const emptyDraft: Draft = { name: '', bank: '', statementDay: '', dueDay: '', billAmount: '', autopay: false, creditLimit: '', countAsDebt: true };

const toDraft = (c: CreditCard, countAsDebt: boolean): Draft => ({
  name: c.name, bank: c.bank, statementDay: String(c.statementDay), dueDay: String(c.dueDay),
  billAmount: c.billAmount ? String(c.billAmount) : '', autopay: !!c.autopay, creditLimit: c.creditLimit ? String(c.creditLimit) : '',
  countAsDebt,
});

/**
 * 信用卡未繳金額在總覽「負債明細」的對應項目 id。
 * 信用卡本身不計入淨資產;使用者勾選時才在負債明細建立一筆(資料格式不變),繳清或刪卡時一併移除。
 */
export const cardDebtId = (cardId: string) => `cardbill-${cardId}`;

const dayOk = (s: string) => { const n = Number(s); return Number.isInteger(n) && n >= 1 && n <= 31; };

function CardForm({ initial, onSubmit, onCancel, submitLabel }: {
  initial: Draft; onSubmit: (d: Draft) => void; onCancel: () => void; submitLabel: string;
}) {
  const [d, setD] = useState<Draft>(initial);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(prev => ({ ...prev, [k]: v }));
  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const errors = {
    name: !d.name.trim() && '請填寫卡片名稱',
    statementDay: !dayOk(d.statementDay) && '請填 1 到 31',
    dueDay: !dayOk(d.dueDay) && '請填 1 到 31',
  };
  const shown: Partial<typeof errors> = showErrors ? errors : {};
  const submit = () => {
    if (Object.values(errors).some(Boolean)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }
    onSubmit(d);
  };
  return (
    <div ref={formRef} className="rounded-2xl border p-4 sm:p-5 bg-sky-50/50 border-sky-100">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Field required label="卡片名稱" error={shown.name} className="col-span-2 lg:col-span-1"><input autoFocus type="text" value={d.name} onChange={e => set('name', e.target.value)} placeholder="例：CUBE 卡" className={inputClass(shown.name)} /></Field>
        <Field label="發卡銀行（選填）"><input type="text" value={d.bank} onChange={e => set('bank', e.target.value)} placeholder="例：國泰世華" className={inputClass()} /></Field>
        <Field required label="結帳日（每月幾號）" error={shown.statementDay}><input type="number" inputMode="numeric" min={1} max={31} value={d.statementDay} onChange={e => set('statementDay', e.target.value)} placeholder="例：5" className={inputClass(shown.statementDay)} /></Field>
        <Field required label="繳款截止日（幾號）" error={shown.dueDay}><input type="number" inputMode="numeric" min={1} max={31} value={d.dueDay} onChange={e => set('dueDay', e.target.value)} placeholder="例：20" className={inputClass(shown.dueDay)} /></Field>
        <Field label="本期應繳"><AmountInput label="本期應繳" value={d.billAmount} onChange={v => set('billAmount', v)} className={inputClass()} /></Field>
        <Field label="信用額度（選填）"><AmountInput scale="large" label="信用額度" value={d.creditLimit} onChange={v => set('creditLimit', v)} className={inputClass()} /></Field>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-gray-700 cursor-pointer w-fit">
        <input type="checkbox" checked={d.autopay} onChange={e => set('autopay', e.target.checked)} className="w-4 h-4 accent-sky-600" />
        已設定自動扣繳
      </label>
      <label className="mt-2 flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={d.countAsDebt} onChange={e => set('countAsDebt', e.target.checked)} className="mt-0.5 w-4 h-4 accent-sky-600" />
        <span>
          本期應繳金額計入總覽的「負債明細」
          <span className="block text-xs text-gray-500">會算進淨資產；按「已繳」或刪除卡片時自動移除，不用到總覽重填。</span>
        </span>
      </label>
      <FormActions className="mt-4" submitLabel={submitLabel} onSubmit={submit} onCancel={onCancel} />
    </div>
  );
}

function StatusChip({ st, card }: { st: CardDueStatus; card: CreditCard }) {
  if (st.paid) return <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-700">本期已繳</span>;
  if (!(card.billAmount > 0)) return <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500">待填本期金額</span>;
  if (st.daysLeft < 0) return <span className="px-2 py-0.5 rounded-full text-xs bg-red-100 text-red-700 font-semibold">逾期 {-st.daysLeft} 天</span>;
  const cls = st.daysLeft <= 3 ? 'bg-amber-100 text-amber-800 font-semibold' : 'bg-sky-50 text-sky-700';
  return <span className={`px-2 py-0.5 rounded-full text-xs ${cls}`}>{st.daysLeft === 0 ? '今天截止' : `${st.daysLeft} 天後截止`}</span>;
}

export function CreditCardSection() {
  const emailEnabled = useEmailEnabled();
  const { creditCards, setCreditCards } = useBillsContext();
  const { liabilities, updateLiability, removeLiability, restoreLiability } = useAssetContext();
  const isLinked = (cardId: string) => liabilities.some(l => l.id === cardDebtId(cardId));
  /** 依勾選與本期金額,建立/更新/移除負債明細裡對應的那一筆 */
  const syncDebt = (card: Pick<CreditCard, 'id' | 'name' | 'billAmount'>, include: boolean) => {
    const id = cardDebtId(card.id);
    const linked = liabilities.some(l => l.id === id);
    if (!include || !(card.billAmount > 0)) {
      if (linked) removeLiability(id);
      return;
    }
    const fields = { name: `${card.name}卡費`, amount: card.billAmount, description: '信用卡本期未繳（由負債頁同步）' };
    if (linked) updateLiability(id, fields);
    else {
      const item: LiabilityItem = { id, ...fields, updatedAt: new Date().toISOString(), icon: 'creditCard' };
      restoreLiability(item, liabilities.length);
    }
  };
  const { toast, undoToast } = useToast();
  const f = useMoneyFormat();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const today = localDateStr();

  const rows = useMemo(
    () => creditCards
      .map(card => ({ card, st: cardDueStatus(card, today) }))
      .sort((a, b) => a.st.dueDate.localeCompare(b.st.dueDate)),
    [creditCards, today],
  );
  const unpaidTotal = rows.filter(r => !r.st.paid).reduce((s, r) => s + (r.card.billAmount || 0), 0);

  const fromDraft = (d: Draft): Omit<CreditCard, 'id' | 'paidPeriod'> => ({
    name: d.name.trim(), bank: d.bank.trim(),
    statementDay: Number(d.statementDay), dueDay: Number(d.dueDay),
    billAmount: Number(d.billAmount) || 0, autopay: d.autopay,
    creditLimit: Number(d.creditLimit) || undefined,
  });

  const handleAdd = (d: Draft) => {
    const card = { ...fromDraft(d), id: `card-${Date.now()}` };
    setCreditCards(prev => [...prev, card]);
    syncDebt(card, d.countAsDebt);
    setAdding(false);
    toast(d.countAsDebt && card.billAmount > 0 ? '已新增信用卡，本期應繳已計入負債明細' : '已新增信用卡');
  };
  const handleUpdate = (id: string, d: Draft) => {
    setCreditCards(prev => prev.map(c => {
      if (c.id !== id) return c;
      const next = { ...c, ...fromDraft(d) };
      // 本期已繳後又填了新的應繳金額 → 視為新一期帳單
      if (next.billAmount > 0 && c.billAmount === 0) delete next.paidPeriod;
      return next;
    }));
    syncDebt({ id, ...fromDraft(d) }, d.countAsDebt);
    setEditingId(null);
    toast('已更新信用卡');
  };
  const handlePaid = (card: CreditCard, st: CardDueStatus) => {
    const before = { paidPeriod: card.paidPeriod, billAmount: card.billAmount };
    const linkedDebt = liabilities.find(l => l.id === cardDebtId(card.id));
    const debtIndex = linkedDebt ? liabilities.indexOf(linkedDebt) : -1;
    setCreditCards(prev => prev.map(c => (c.id === card.id ? { ...c, paidPeriod: st.period, billAmount: 0 } : c)));
    if (linkedDebt) removeLiability(linkedDebt.id);
    undoToast(`已標記「${card.name}」${st.period.slice(5)} 月帳單已繳${linkedDebt ? '，負債明細已移除' : ''}`, () => {
      setCreditCards(prev => prev.map(c => (c.id === card.id ? { ...c, ...before } : c)));
      if (linkedDebt) restoreLiability(linkedDebt, debtIndex);
    });
  };
  const handleDelete = (card: CreditCard) => {
    const { removed, index } = removeById(creditCards, card.id);
    if (!removed) return;
    const linkedDebt = liabilities.find(l => l.id === cardDebtId(card.id));
    const debtIndex = linkedDebt ? liabilities.indexOf(linkedDebt) : -1;
    setCreditCards(prev => prev.filter(c => c.id !== card.id));
    if (linkedDebt) removeLiability(linkedDebt.id);
    undoToast(`已刪除「${card.name}」`, () => {
      setCreditCards(prev => restoreInto(prev, removed, index));
      if (linkedDebt) restoreLiability(linkedDebt, debtIndex);
    });
  };

  return (
    <div>
      <SectionHeader title="信用卡帳單" color="bg-sky-500">
        <button onClick={() => { setAdding(v => !v); setEditingId(null); }} className={addButton}>
          <Plus className="w-3.5 h-3.5" /> 新增信用卡
        </button>
      </SectionHeader>
      <p className="text-xs text-gray-500 -mt-2 mb-4">
        記錄結帳日與繳款日，快到期時提醒你繳費{emailEnabled ? '（可在設定頁開啟 Email 提醒）' : ''}。勾選「計入負債明細」的卡片，本期應繳會自動同步到總覽的負債明細並算進淨資產，繳清後自動移除。
      </p>

      {adding && (
        <div className="mb-4">
          <CardForm initial={emptyDraft} onSubmit={handleAdd} onCancel={() => setAdding(false)} submitLabel="新增" />
        </div>
      )}

      {rows.length > 0 && (
        <div className="flex flex-wrap gap-x-6 gap-y-1 mb-3 text-sm text-gray-600">
          <span>未繳合計 <b className="text-rose-600">{f.money(unpaidTotal)}</b></span>
          <span>共 {rows.length} 張卡</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden divide-y divide-gray-50">
        {rows.map(({ card, st }) => editingId === card.id ? (
          <div key={card.id} className="p-3">
            <CardForm initial={toDraft(card, isLinked(card.id))} onSubmit={d => handleUpdate(card.id, d)} onCancel={() => setEditingId(null)} submitLabel="儲存" />
          </div>
        ) : (
          <div key={card.id} className="group flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center shrink-0">
              <CardIcon className="w-4 h-4 text-sky-600" />
            </div>
            <div className="flex-1 min-w-[10rem]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-gray-900">{card.name}</span>
                {card.bank && <span className="text-xs text-gray-400">{card.bank}</span>}
                <StatusChip st={st} card={card} />
                {isLinked(card.id) && <span className="px-2 py-0.5 rounded-full text-xs bg-rose-50 text-rose-700">已計入負債</span>}
                {card.autopay && <span className="px-2 py-0.5 rounded-full text-xs bg-violet-50 text-violet-700">自動扣繳</span>}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                每月 {card.statementDay} 號結帳 · {card.dueDay} 號截止 · 本期截止 {st.dueDate} · 下次結帳 {st.nextStatementDate}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-400">本期應繳</p>
              <p className="font-semibold text-gray-900 tabular-nums">{card.billAmount > 0 ? f.money(card.billAmount) : '—'}</p>
              {card.creditLimit ? <p className="text-[11px] text-gray-400">額度 {f.wan(card.creditLimit)}</p> : null}
            </div>
            <div className="flex items-center gap-1">
              {!st.paid && card.billAmount > 0 && (
                <button onClick={() => handlePaid(card, st)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 已繳
                </button>
              )}
              <button aria-label={`編輯「${card.name}」`} title="編輯" onClick={() => { setEditingId(card.id); setAdding(false); }} className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"><Pencil className="w-3.5 h-3.5" /></button>
              <button aria-label={`刪除「${card.name}」`} title="刪除" onClick={() => handleDelete(card)} className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
        {rows.length === 0 && !adding && (
          <div className="py-8 text-center text-gray-400 text-sm">尚未新增信用卡</div>
        )}
      </div>
    </div>
  );
}
