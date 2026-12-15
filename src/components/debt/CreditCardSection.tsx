"use client";

import { useMemo, useState } from 'react';
import { Plus, Check, Pencil, Trash2, CreditCard as CardIcon, CheckCircle2 } from 'lucide-react';
import type { CreditCard } from '../../types';
import { useBillsContext } from '../../context/BillsContext';
import { useToast } from '../../context/ToastContext';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useEmailEnabled } from '../../hooks/useEmailEnabled';
import { cardDueStatus, type CardDueStatus } from '../../lib/creditCard';
import { localDateStr } from '../../lib/dateUtils';
import { removeById, restoreInto } from '../../lib/undo';
import { AmountInput } from '../ui/AmountInput';
import { SectionHeader } from './SectionHeader';

type Draft = { name: string; bank: string; statementDay: string; dueDay: string; billAmount: string; autopay: boolean; creditLimit: string };

const emptyDraft: Draft = { name: '', bank: '', statementDay: '', dueDay: '', billAmount: '', autopay: false, creditLimit: '' };

const toDraft = (c: CreditCard): Draft => ({
  name: c.name, bank: c.bank, statementDay: String(c.statementDay), dueDay: String(c.dueDay),
  billAmount: c.billAmount ? String(c.billAmount) : '', autopay: !!c.autopay, creditLimit: c.creditLimit ? String(c.creditLimit) : '',
});

const dayOk = (s: string) => { const n = Number(s); return Number.isInteger(n) && n >= 1 && n <= 31; };

function CardForm({ initial, onSubmit, onCancel, submitLabel }: {
  initial: Draft; onSubmit: (d: Draft) => void; onCancel: () => void; submitLabel: string;
}) {
  const [d, setD] = useState<Draft>(initial);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(prev => ({ ...prev, [k]: v }));
  const valid = d.name.trim() && dayOk(d.statementDay) && dayOk(d.dueDay);
  const input = 'w-full border rounded-lg p-2 text-sm';
  return (
    <div className="rounded-2xl border p-5 bg-sky-50/50 border-sky-100">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="col-span-2 lg:col-span-1"><label className="block text-xs text-gray-500 mb-1">卡片名稱</label><input autoFocus type="text" value={d.name} onChange={e => set('name', e.target.value)} placeholder="例：CUBE 卡" className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">發卡銀行</label><input type="text" value={d.bank} onChange={e => set('bank', e.target.value)} placeholder="國泰世華" className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">結帳日（每月幾號）</label><input type="number" min={1} max={31} value={d.statementDay} onChange={e => set('statementDay', e.target.value)} placeholder="5" className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">繳款截止日（每月幾號）</label><input type="number" min={1} max={31} value={d.dueDay} onChange={e => set('dueDay', e.target.value)} placeholder="20" className={input} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">本期應繳</label><AmountInput value={d.billAmount} onChange={v => set('billAmount', v)} className={`${input} text-right`} /></div>
        <div><label className="block text-xs text-gray-500 mb-1">信用額度（選填）</label><AmountInput value={d.creditLimit} onChange={v => set('creditLimit', v)} className={`${input} text-right`} /></div>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-gray-700 cursor-pointer w-fit">
        <input type="checkbox" checked={d.autopay} onChange={e => set('autopay', e.target.checked)} className="w-4 h-4 accent-sky-600" />
        已設定自動扣繳
      </label>
      {!valid && (d.statementDay || d.dueDay) && <p className="mt-2 text-xs text-rose-600">結帳日與繳款日請填 1–31 的數字</p>}
      <div className="mt-4 flex gap-2">
        <button disabled={!valid} onClick={() => onSubmit(d)} className="px-4 py-2 text-white rounded-lg text-sm flex items-center gap-1 bg-sky-600 hover:bg-sky-700 disabled:opacity-40"><Check className="w-4 h-4" /> {submitLabel}</button>
        <button onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm">取消</button>
      </div>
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
    setCreditCards(prev => [...prev, { ...fromDraft(d), id: `card-${Date.now()}` }]);
    setAdding(false);
    toast('已新增信用卡');
  };
  const handleUpdate = (id: string, d: Draft) => {
    setCreditCards(prev => prev.map(c => {
      if (c.id !== id) return c;
      const next = { ...c, ...fromDraft(d) };
      // 本期已繳後又填了新的應繳金額 → 視為新一期帳單
      if (next.billAmount > 0 && c.billAmount === 0) delete next.paidPeriod;
      return next;
    }));
    setEditingId(null);
    toast('已更新信用卡');
  };
  const handlePaid = (card: CreditCard, st: CardDueStatus) => {
    const before = { paidPeriod: card.paidPeriod, billAmount: card.billAmount };
    setCreditCards(prev => prev.map(c => (c.id === card.id ? { ...c, paidPeriod: st.period, billAmount: 0 } : c)));
    undoToast(`已標記「${card.name}」${st.period.slice(5)} 月帳單已繳`, () =>
      setCreditCards(prev => prev.map(c => (c.id === card.id ? { ...c, ...before } : c))));
  };
  const handleDelete = (card: CreditCard) => {
    const { removed, index } = removeById(creditCards, card.id);
    if (!removed) return;
    setCreditCards(prev => prev.filter(c => c.id !== card.id));
    undoToast(`已刪除「${card.name}」`, () => setCreditCards(prev => restoreInto(prev, removed, index)));
  };

  return (
    <div>
      <SectionHeader title="信用卡帳單" color="bg-sky-500">
        <button onClick={() => { setAdding(v => !v); setEditingId(null); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-sky-50 text-sky-700 hover:bg-sky-100">
          <Plus className="w-3.5 h-3.5" /> 新增
        </button>
      </SectionHeader>
      <p className="text-xs text-gray-500 -mt-2 mb-4">
        記錄結帳日與繳款日，快到期時提醒你繳費{emailEnabled ? '（可在設定頁開啟 Email 提醒）' : ''}。帳單只用來提醒，不計入淨資產；未繳卡費要計入負債，請在總覽的「負債明細」登錄。
      </p>

      {adding && (
        <div className="mb-4">
          <CardForm initial={emptyDraft} onSubmit={handleAdd} onCancel={() => setAdding(false)} submitLabel="確認新增" />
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
            <CardForm initial={toDraft(card)} onSubmit={d => handleUpdate(card.id, d)} onCancel={() => setEditingId(null)} submitLabel="儲存" />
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
