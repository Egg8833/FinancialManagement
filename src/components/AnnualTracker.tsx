"use client";

import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useSettingsContext } from '../context/SettingsContext';
import type { AnnualEntryCategory } from '../types';
import { useStickyState } from '../hooks/useStickyState';
import { CellModal, EditableFixedCell, ClickableCell } from './annual/AnnualCells';
import { useIncomeEntries } from '../hooks/useIncomeEntries';

type MonthlyOverrides = Record<string, { fixedIncome?: number; fixedExpense?: number }>;

// ─── 常數 ──────────────────────────────────────────────────────────────────────

const MONTH_LABELS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];

const ONE_TIME_INCOME_CATS: { key: AnnualEntryCategory; label: string; color: string }[] = [
  { key: 'dividend',     label: '股利',   color: 'text-emerald-600' },
  { key: 'bonus',        label: '獎金',   color: 'text-blue-600'    },
  { key: 'other_income', label: '其他收入', color: 'text-violet-600' },
];

// ─── Cell Modal（一次性項目新增/刪除）─────────────────────────────────────────

export function AnnualTracker() {
  const { showValues } = useSettingsContext();
  const { setAnnualEntries, cashflowTemplate } = useCashFlowContext();

  const [monthlyOverrides, setMonthlyOverrides] = useStickyState<MonthlyOverrides>({}, 'app-monthly-overrides-v1');

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [modal, setModal] = useState<{ month: number; cat: AnnualEntryCategory; label: string } | null>(null);

  // 預設固定月收入 / 月支出
  const defaultFixedIncome  = useMemo(() => cashflowTemplate.income.reduce( (s, i) => s + i.amount, 0), [cashflowTemplate.income]);
  const defaultFixedExpense = useMemo(() => cashflowTemplate.expense.reduce((s, i) => s + i.amount, 0), [cashflowTemplate.expense]);

  const overrideKey = (month: number) => `${year}-${month}`;

  const getFixedIncome  = (m: number) => monthlyOverrides[overrideKey(m)]?.fixedIncome  ?? defaultFixedIncome;
  const getFixedExpense = (m: number) => monthlyOverrides[overrideKey(m)]?.fixedExpense ?? defaultFixedExpense;

  const saveOverride = (m: number, field: 'fixedIncome' | 'fixedExpense', val: number) => {
    setMonthlyOverrides(prev => ({
      ...prev,
      [overrideKey(m)]: { ...prev[overrideKey(m)], [field]: val },
    }));
  };

  const resetOverride = (m: number, field: 'fixedIncome' | 'fixedExpense') => {
    setMonthlyOverrides(prev => {
      const entry = { ...prev[overrideKey(m)] };
      delete entry[field];
      return Object.keys(entry).length > 0
        ? { ...prev, [overrideKey(m)]: entry }
        : Object.fromEntries(Object.entries(prev).filter(([k]) => k !== overrideKey(m)));
    });
  };

  // one-time entries
  // 含股票頁自動算出的股利收入
  const incomeEntries = useIncomeEntries();
  const yearEntries = useMemo(() => incomeEntries.filter(e => e.year === year), [incomeEntries, year]);
  const getEntries = (m: number, cat: AnnualEntryCategory) => yearEntries.filter(e => e.month === m && e.category === cat);
  const getTotal   = (m: number, cat: AnnualEntryCategory) => getEntries(m, cat).reduce((s, e) => s + e.amount, 0);

  const addEntry = (m: number, cat: AnnualEntryCategory, name: string, amount: number) => {
    setAnnualEntries(prev => [...prev, { id: Date.now().toString(), year, month: m, name, amount, category: cat }]);
  };
  const deleteEntry = (id: string) => setAnnualEntries(prev => prev.filter(e => e.id !== id));

  // 月資料(12 列純計算,不需 memo;避免依賴漏列造成過期資料)
  const rows = MONTH_LABELS.map((label, idx) => {
    const m           = idx + 1;
    const fixedInc    = getFixedIncome(m);
    const fixedExp    = getFixedExpense(m);
    const dividend    = getTotal(m, 'dividend');
    const bonus       = getTotal(m, 'bonus');
    const otherInc    = getTotal(m, 'other_income');
    const oneTimeExp  = getTotal(m, 'one_time_expense');
    const totalInc    = fixedInc + dividend + bonus + otherInc;
    const totalExp    = fixedExp + oneTimeExp;
    return { label, m, fixedInc, fixedExp, dividend, bonus, otherInc, oneTimeExp, totalInc, totalExp, net: totalInc - totalExp };
  });

  // 全年合計
  const totals = useMemo(() => ({
    fixedInc:   rows.reduce((s, r) => s + r.fixedInc,   0),
    dividend:   rows.reduce((s, r) => s + r.dividend,   0),
    bonus:      rows.reduce((s, r) => s + r.bonus,      0),
    otherInc:   rows.reduce((s, r) => s + r.otherInc,   0),
    totalInc:   rows.reduce((s, r) => s + r.totalInc,   0),
    fixedExp:   rows.reduce((s, r) => s + r.fixedExp,   0),
    oneTimeExp: rows.reduce((s, r) => s + r.oneTimeExp, 0),
    totalExp:   rows.reduce((s, r) => s + r.totalExp,   0),
    net:        rows.reduce((s, r) => s + r.net,        0),
  }), [rows]);

  const fmt = (n: number) => (showValues ? n.toLocaleString('en-US') : '****');
  const fmtOpt = (n: number) => n === 0 ? (showValues ? '—' : '—') : fmt(n);
  const netCell = (n: number) => {
    if (!showValues) return <span className="text-gray-400">****</span>;
    if (n === 0) return <span className="text-gray-400">—</span>;
    return n > 0
      ? <span className="font-bold text-emerald-600">+{n.toLocaleString('en-US')}</span>
      : <span className="font-bold text-rose-600">{n.toLocaleString('en-US')}</span>;
  };

  return (
    <div className="mt-10">
      {/* Section header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">年度現金流追蹤</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            固定收支自動帶入每月，可按月調整 &bull; ✦ 欄可點擊新增一次性項目
          </p>
        </div>
        <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-sm">
          <button aria-label="上一年" title="上一年" onClick={() => setYear(y => y - 1)} className="p-1 hover:bg-gray-100 rounded-lg">
            <ChevronLeft className="w-4 h-4 text-gray-500" />
          </button>
          <span className="font-bold text-gray-900 w-12 text-center">{year}</span>
          <button aria-label="下一年" title="下一年" onClick={() => setYear(y => y + 1)} className="p-1 hover:bg-gray-100 rounded-lg">
            <ChevronRight className="w-4 h-4 text-gray-500" />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500">
              <th className="px-4 py-3 text-left font-semibold text-gray-700">月份</th>
              <th className="px-3 py-3 text-right font-semibold">固定收入 ✎</th>
              <th className="px-3 py-3 text-right font-semibold text-emerald-600">股利 ✦</th>
              <th className="px-3 py-3 text-right font-semibold text-blue-600">獎金 ✦</th>
              <th className="px-3 py-3 text-right font-semibold text-violet-600">其他收入 ✦</th>
              <th className="px-3 py-3 text-right font-semibold text-gray-700 bg-emerald-50/40">收入小計</th>
              <th className="px-3 py-3 text-right font-semibold">固定支出 ✎</th>
              <th className="px-3 py-3 text-right font-semibold text-rose-600">一次性支出 ✦</th>
              <th className="px-3 py-3 text-right font-semibold text-gray-700 bg-rose-50/40">支出小計</th>
              <th className="px-3 py-3 text-right font-semibold text-gray-700 bg-indigo-50/40">月淨結餘</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-50">
            {rows.map(row => {
              const ov = monthlyOverrides[overrideKey(row.m)];
              return (
                <tr key={row.m} className="hover:bg-gray-50/60 transition-colors">
                  <td className="px-4 py-2.5 font-bold text-gray-700 whitespace-nowrap">{row.label}</td>

                  {/* 固定收入（可編輯） */}
                  <EditableFixedCell
                    defaultValue={defaultFixedIncome}
                    override={ov?.fixedIncome}
                    showValues={showValues}
                    onSave={v => saveOverride(row.m, 'fixedIncome', v)}
                    onReset={() => resetOverride(row.m, 'fixedIncome')}
                  />

                  {/* 一次性收入（彈窗） */}
                  {ONE_TIME_INCOME_CATS.map(cat => (
                    <ClickableCell
                      key={cat.key}
                      value={getTotal(row.m, cat.key)}
                      showValues={showValues}
                      onClick={() => setModal({ month: row.m, cat: cat.key, label: cat.label })}
                    />
                  ))}

                  {/* 收入小計 */}
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700 bg-emerald-50/20">
                    {fmt(row.totalInc)}
                  </td>

                  {/* 固定支出（可編輯） */}
                  <EditableFixedCell
                    defaultValue={defaultFixedExpense}
                    override={ov?.fixedExpense}
                    showValues={showValues}
                    onSave={v => saveOverride(row.m, 'fixedExpense', v)}
                    onReset={() => resetOverride(row.m, 'fixedExpense')}
                  />

                  {/* 一次性支出（彈窗） */}
                  <ClickableCell
                    value={row.oneTimeExp}
                    showValues={showValues}
                    onClick={() => setModal({ month: row.m, cat: 'one_time_expense', label: '一次性支出' })}
                  />

                  {/* 支出小計 */}
                  <td className="px-3 py-2.5 text-right font-bold text-rose-700 bg-rose-50/20">
                    {fmt(row.totalExp)}
                  </td>

                  {/* 月淨結餘 */}
                  <td className="px-3 py-2.5 text-right bg-indigo-50/20">
                    {netCell(row.net)}
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* 全年合計 */}
          <tfoot>
            <tr className="border-t-2 border-gray-200 bg-gray-50 text-sm font-bold">
              <td className="px-4 py-3 text-gray-900 text-xs uppercase tracking-wider">全年合計</td>
              <td className="px-3 py-3 text-right text-gray-700">{fmt(totals.fixedInc)}</td>
              <td className="px-3 py-3 text-right text-emerald-700">{fmtOpt(totals.dividend)}</td>
              <td className="px-3 py-3 text-right text-blue-700">{fmtOpt(totals.bonus)}</td>
              <td className="px-3 py-3 text-right text-violet-700">{fmtOpt(totals.otherInc)}</td>
              <td className="px-3 py-3 text-right text-emerald-800 bg-emerald-50">{fmt(totals.totalInc)}</td>
              <td className="px-3 py-3 text-right text-gray-700">{fmt(totals.fixedExp)}</td>
              <td className="px-3 py-3 text-right text-rose-700">{fmtOpt(totals.oneTimeExp)}</td>
              <td className="px-3 py-3 text-right text-rose-800 bg-rose-50">{fmt(totals.totalExp)}</td>
              <td className="px-3 py-3 text-right bg-indigo-50">{netCell(totals.net)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Modal */}
      {modal && (
        <CellModal
          year={year}
          month={modal.month}
          label={modal.label}
          entries={getEntries(modal.month, modal.cat)}
          onAdd={(name, amount) => addEntry(modal.month, modal.cat, name, amount)}
          onDelete={deleteEntry}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
