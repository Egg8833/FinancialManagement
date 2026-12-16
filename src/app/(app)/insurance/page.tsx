"use client";

import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, ShieldCheck, CalendarClock } from 'lucide-react';
import type { InsurancePolicy } from '../../../types';
import { useBillsContext } from '../../../context/BillsContext';
import { usePortfolioSummary } from '../../../context/AppContext';
import { useToast } from '../../../context/ToastContext';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { localDateStr } from '../../../lib/dateUtils';
import { removeById, restoreInto } from '../../../lib/undo';
import { useEmailEnabled } from '../../../hooks/useEmailEnabled';
import {
  INSURANCE_TYPE_LABELS, FREQUENCY_LABELS, annualPremium, isPaidUp, payEndDate, nextPremiumDate,
  premiumsByMonth, summaryByType, daysBetween, premiumDates,
} from '../../../lib/insurance';
import { primaryButton } from '../../../components/ui/Field';
import { PageIntro } from '../../../components/ui/PageIntro';
import { PolicyForm, type PolicyInput } from '../../../components/insurance/PolicyForm';

/** 保費占年收入的參考上限(常見建議約 10%) */
const PREMIUM_INCOME_RATIO_HINT = 0.1;
const UPCOMING_DAYS = 60;

export default function InsurancePage() {
  const { insurancePolicies: policies, setInsurancePolicies } = useBillsContext();
  const { avgMonthlyIncome: totalMonthlyIncome } = usePortfolioSummary();
  const { toast, undoToast } = useToast();
  const f = useMoneyFormat();
  const emailEnabled = useEmailEnabled();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const today = localDateStr();
  const year = Number(today.slice(0, 4));

  const activePolicies = useMemo(() => policies.filter(p => !isPaidUp(p, today)), [policies, today]);
  const totalAnnual = activePolicies.reduce((s, p) => s + annualPremium(p), 0);
  const totalCoverage = policies.reduce((s, p) => s + p.coverage, 0);
  const totalCashValue = policies.reduce((s, p) => s + (p.cashValue ?? 0), 0);
  const annualIncome = totalMonthlyIncome * 12;
  const incomeRatio = annualIncome > 0 ? totalAnnual / annualIncome : null;

  const months = useMemo(() => premiumsByMonth(policies, year), [policies, year]);
  const maxMonth = Math.max(...months, 1);
  const byType = useMemo(() => summaryByType(policies, today), [policies, today]);

  const upcoming = useMemo(() => {
    const until = localDateStr(new Date(Date.now() + UPCOMING_DAYS * 86_400_000));
    return policies
      .flatMap(p => premiumDates(p, today, until).map(date => ({ p, date })))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [policies, today]);

  const handleAdd = (input: PolicyInput) => {
    setInsurancePolicies(prev => [...prev, { ...input, id: `ins-${Date.now()}` }]);
    setAdding(false);
    toast('已新增保單');
  };
  const handleUpdate = (id: string, input: PolicyInput) => {
    setInsurancePolicies(prev => prev.map(p => (p.id === id ? { ...input, id } : p)));
    setEditingId(null);
    toast('已更新保單');
  };
  const handleDelete = (p: InsurancePolicy) => {
    const { removed, index } = removeById(policies, p.id);
    if (!removed) return;
    setInsurancePolicies(prev => prev.filter(x => x.id !== p.id));
    undoToast(`已刪除「${p.name}」`, () => setInsurancePolicies(prev => restoreInto(prev, removed, index)));
  };

  return (
    <>
      <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">保單管理</h1>
          <p className="text-sm text-gray-500 mt-1">整理每張保單的保費、繳費期、保額與解約金</p>
        </div>
        <button
          onClick={() => { setAdding(v => !v); setEditingId(null); }}
          className={primaryButton}
        >
          <Plus className="w-4 h-4" /> 新增保單
        </button>
      </div>

      <PageIntro
        id="insurance"
        title="這頁可以幫你做什麼？"
        points={[
          <>把散在各家保險公司的保單集中在一起，一眼看出<b>每年保費總額</b>與<b>保額</b>。</>,
          <>依契約生效日推算每期繳費日，列出未來 {UPCOMING_DAYS} 天要繳的保費{emailEnabled ? '；在設定頁開啟 Email 提醒，繳費前 7 天會寄信通知' : ''}。</>,
          <>「保障類型」看出哪類保障太多或缺漏；保費占年收入的比例幫你檢查保費負擔。</>,
          <>解約金只用來參考，不會自動計入淨資產；要計入的話請在總覽的資產卡片另外登錄。</>,
        ]}
        tip="先從保費最高的那張保單開始填，保單上的「契約生效日」與「繳費年期」都印在首頁。"
      />

      {adding && (
        <div className="mb-6">
          <PolicyForm onSubmit={handleAdd} onCancel={() => setAdding(false)} submitLabel="新增" />
        </div>
      )}

      {/* 沒有保單時四格都是 0,只會讓人以為壞掉;先只顯示下方的「新增第一張保單」 */}
      {policies.length > 0 && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Kpi label="每年保費（繳費中）" value={f.money(totalAnnual)} sub={`${activePolicies.length} 張繳費中 · 共 ${policies.length} 張`} />
        <Kpi
          label="保費占年收入"
          value={incomeRatio === null ? '—' : `${(incomeRatio * 100).toFixed(1)}%`}
          sub={incomeRatio === null ? '收支頁填入收入後顯示'
            : incomeRatio > PREMIUM_INCOME_RATIO_HINT ? '高於常見建議的 10%' : '在常見建議的 10% 內'}
          tone={incomeRatio !== null && incomeRatio > PREMIUM_INCOME_RATIO_HINT ? 'warn' : undefined}
        />
        <Kpi label="總保額" value={f.wan(totalCoverage)} sub="各保單保額加總" />
        <Kpi label="解約金合計" value={f.money(totalCashValue)} sub="不計入淨資產" />
      </div>
      )}

      {policies.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h2 className="font-bold text-gray-900 mb-4">{year} 年每月保費</h2>
            <div className="flex items-end gap-1.5 h-40" role="img" aria-label={`${year} 年每月保費長條圖`}>
              {months.map((v, i) => (
                <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <div
                    className={`w-full rounded-t ${v > 0 ? 'bg-teal-500' : 'bg-gray-100'}`}
                    style={{ height: `${Math.max(v / maxMonth * 100, v > 0 ? 4 : 2)}%` }}
                    title={`${i + 1} 月：${f.money(v)}`}
                  />
                  <span className="text-[10px] text-gray-400">{i + 1}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-3">滑鼠移到長條上可看金額；保費集中的月份記得預留現金。</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h2 className="font-bold text-gray-900 mb-4">保障類型</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-400 text-left">
                  <th className="font-medium pb-2">類型</th>
                  <th className="font-medium pb-2 text-right">張數</th>
                  <th className="font-medium pb-2 text-right">保額</th>
                  <th className="font-medium pb-2 text-right">年繳保費</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {byType.map(t => (
                  <tr key={t.type}>
                    <td className="py-2 text-gray-700">{INSURANCE_TYPE_LABELS[t.type]}</td>
                    <td className="py-2 text-right tabular-nums text-gray-500">{t.count}</td>
                    <td className="py-2 text-right tabular-nums">{f.wan(t.coverage)}</td>
                    <td className="py-2 text-right tabular-nums">{f.money(t.annualPremium)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {upcoming.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-6">
          <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2"><CalendarClock className="w-4 h-4 text-teal-600" />未來 {UPCOMING_DAYS} 天要繳的保費</h2>
          <ul className="divide-y divide-gray-50">
            {upcoming.map(({ p, date }) => {
              const days = daysBetween(today, date);
              return (
                <li key={`${p.id}-${date}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-gray-700">{date} · {p.name}<span className="text-gray-400 text-xs ml-1">{p.insurer}</span></span>
                  <span className="flex items-center gap-2">
                    <span className={`text-xs ${days <= 7 ? 'text-amber-700 font-semibold' : 'text-gray-400'}`}>{days === 0 ? '今天' : `${days} 天後`}</span>
                    <span className="font-semibold tabular-nums">{f.money(p.premium)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden divide-y divide-gray-50">
        {policies.map(p => editingId === p.id ? (
          <div key={p.id} className="p-3">
            <PolicyForm initial={p} onSubmit={input => handleUpdate(p.id, input)} onCancel={() => setEditingId(null)} submitLabel="儲存" />
          </div>
        ) : (
          <PolicyRow key={p.id} p={p} today={today} onEdit={() => { setEditingId(p.id); setAdding(false); }} onDelete={() => handleDelete(p)} />
        ))}
        {policies.length === 0 && !adding && (
          <div className="py-12 text-center text-sm">
            <ShieldCheck className="w-8 h-8 mx-auto mb-2 text-gray-300" />
            <p className="font-medium text-gray-700">還沒有保單</p>
            <p className="text-xs text-gray-500 mt-1">拿出保費最高的那張保單，填保單名稱、每期保費與契約生效日就好。</p>
            <button
              onClick={() => { setAdding(true); setEditingId(null); }}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700"
            >
              新增第一張保單
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'warn' }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-xl font-bold mt-1 tabular-nums ${tone === 'warn' ? 'text-amber-600' : 'text-gray-900'}`}>{value}</p>
      <p className={`text-xs mt-1 ${tone === 'warn' ? 'text-amber-600' : 'text-gray-400'}`}>{sub}</p>
    </div>
  );
}

function PolicyRow({ p, today, onEdit, onDelete }: { p: InsurancePolicy; today: string; onEdit: () => void; onDelete: () => void }) {
  const f = useMoneyFormat();
  const paidUp = isPaidUp(p, today);
  const end = payEndDate(p);
  const next = nextPremiumDate(p, today);
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
        <ShieldCheck className="w-4 h-4 text-teal-600" />
      </div>
      <div className="flex-1 min-w-[12rem]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-gray-900">{p.name}</span>
          <span className="px-2 py-0.5 rounded-full text-xs bg-teal-50 text-teal-700">{INSURANCE_TYPE_LABELS[p.type]}</span>
          {paidUp && <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-700">已繳費期滿</span>}
        </div>
        <p className="text-xs text-gray-500 mt-0.5">
          {[p.insurer, p.insured && `被保人 ${p.insured}`, `${p.startDate} 生效`, end ? `繳至 ${end}` : '終身繳費'].filter(Boolean).join(' · ')}
        </p>
        {p.notes && <p className="text-xs text-gray-400 mt-0.5">{p.notes}</p>}
      </div>
      <div className="text-right text-sm">
        <p className="tabular-nums"><span className="text-xs text-gray-400 mr-1">{FREQUENCY_LABELS[p.frequency]}</span>{f.money(p.premium)}</p>
        <p className="text-xs text-gray-400">保額 {f.wan(p.coverage)}{p.cashValue ? ` · 解約金 ${f.wan(p.cashValue)}` : ''}</p>
        {!paidUp && next && <p className="text-xs text-teal-700">下次繳費 {next}</p>}
      </div>
      <div className="flex items-center gap-1">
        <button aria-label={`編輯「${p.name}」`} title="編輯" onClick={onEdit} className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"><Pencil className="w-3.5 h-3.5" /></button>
        <button aria-label={`刪除「${p.name}」`} title="刪除" onClick={onDelete} className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}
