"use client";

import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCashFlowContext, MONTHLY_OVERRIDES_KEY } from '../context/CashFlowContext';
import { useSettingsContext } from '../context/SettingsContext';
import type { AnnualEntryCategory } from '../types';
import { useStickyState } from '../hooks/useStickyState';
import { CellModal, EditableFixedCell, ClickableCell } from './annual/AnnualCells';
import { useCashflowSources } from '../hooks/useCashflowSources';
import { annualCashflowRow, ONE_TIME_INCOME_CATEGORIES } from '../lib/cashflowCalc';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

type MonthlyOverrides = Record<string, { fixedIncome?: number; fixedExpense?: number }>;

// ─── 常數 ──────────────────────────────────────────────────────────────────────

const MONTH_LABELS = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];

const ONE_TIME_INCOME_CATS: { key: AnnualEntryCategory; rowKey: 'dividend' | 'bonus' | 'otherInc'; label: string }[] = [
  { key: 'dividend',     rowKey: 'dividend', label: '股利' },
  { key: 'bonus',        rowKey: 'bonus',    label: '獎金' },
  { key: 'other_income', rowKey: 'otherInc', label: '其他收入' },
];

// ─── Cell Modal（一次性項目新增/刪除）─────────────────────────────────────────

export function AnnualTracker() {
  const mf = useMoneyFormat();
  const { showValues } = useSettingsContext();
  const { setAnnualEntries } = useCashFlowContext();
  // 與收支頁、年度回顧同一套計算來源
  const sources = useCashflowSources();

  const [monthlyOverrides, setMonthlyOverrides] = useStickyState<MonthlyOverrides>({}, MONTHLY_OVERRIDES_KEY);

  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [modal, setModal] = useState<{ month: number; cat: AnnualEntryCategory; label: string } | null>(null);

  const overrideKey = (month: number) => `${year}-${month}`;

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

  // 一次性項目,含股票頁自動算出的股利收入;「一次性支出」欄涵蓋旅遊、醫療、設備等所有支出類別
  const yearEntries = useMemo(() => sources.entries.filter(e => e.year === year), [sources.entries, year]);
  const getEntries = (m: number, cat: AnnualEntryCategory) => yearEntries.filter(e => e.month === m
    && (cat === 'one_time_expense' ? !ONE_TIME_INCOME_CATEGORIES.has(e.category) : e.category === cat));

  const addEntry = (m: number, cat: AnnualEntryCategory, name: string, amount: number) => {
    setAnnualEntries(prev => [...prev, { id: Date.now().toString(), year, month: m, name, amount, category: cat }]);
  };
  const deleteEntry = (id: string) => setAnnualEntries(prev => prev.filter(e => e.id !== id));

  // 月資料(12 列純計算,不需 memo;避免依賴漏列造成過期資料)
  // 未來月份與沒有紀錄的過去月份:沿用最近的固定收支推估,標示「預估」
  const now = new Date();
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rows = MONTH_LABELS.map((label, idx) => {
    const m = idx + 1;
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const estimate = key > thisMonthKey ? 'future' as const : !sources.monthlyRecords[key] ? 'noRecord' as const : null;
    return { label, m, estimate, ...annualCashflowRow(sources, key, monthlyOverrides[overrideKey(m)]) };
  });
  const hasEstimate = rows.some(r => r.estimate);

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

  const fmt = mf.num;
  const fmtOpt = (n: number) => n === 0 ? '—' : fmt(n);
  const netCell = (n: number) => {
    if (!showValues) return <span className="text-gray-400">****</span>;
    if (n === 0) return <span className="text-gray-400">—</span>;
    return n > 0
      ? <span className="font-bold text-rose-600">{mf.signed(n)}</span>
      : <span className="font-bold text-emerald-600">{mf.signed(n)}</span>;
  };

  return (
    <div className="mt-10">
      {/* Section header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">年度現金流追蹤</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            固定收支依各月紀錄帶入（收入含存款利息，支出含貸款、質押利息與保費），可按月調整 &bull; ✎ 欄點數字可修改；✦ 欄點一下可新增一次性項目
          </p>
          {hasEstimate && (
            <p className="text-xs text-gray-500 mt-1">標「預估」的月份還沒發生或沒有紀錄，數字是沿用固定收支推估的，全年合計也包含這些推估。</p>
          )}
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
              <th className="px-3 py-3 text-right font-semibold">股利 ✦</th>
              <th className="px-3 py-3 text-right font-semibold">獎金 ✦</th>
              <th className="px-3 py-3 text-right font-semibold">其他收入 ✦</th>
              <th className="px-3 py-3 text-right font-semibold text-rose-700 bg-rose-50/40">收入小計</th>
              <th className="px-3 py-3 text-right font-semibold">固定支出 ✎</th>
              <th className="px-3 py-3 text-right font-semibold ">一次性支出 ✦</th>
              <th className="px-3 py-3 text-right font-semibold text-emerald-700 bg-emerald-50/40">支出小計</th>
              <th className="px-3 py-3 text-right font-semibold text-gray-700 bg-indigo-50/40">月淨結餘</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-50">
            {rows.map(row => {
              const ov = monthlyOverrides[overrideKey(row.m)];
              return (
                <tr key={row.m} className={`hover:bg-gray-50/60 transition-colors ${row.estimate === 'future' ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-2.5 font-bold text-gray-700 whitespace-nowrap">
                    {row.label}
                    {row.estimate && (
                      <span
                        className="ml-1.5 px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-medium text-gray-500 align-middle"
                        title={row.estimate === 'future' ? '尚未發生，沿用目前的固定收支推估' : '這個月沒有收支紀錄，沿用最近的固定收支推估'}
                      >
                        預估
                      </span>
                    )}
                  </td>

                  {/* 固定收入（可編輯） */}
                  <EditableFixedCell
                    defaultValue={row.defaultFixedInc}
                    override={ov?.fixedIncome}
                    onSave={v => saveOverride(row.m, 'fixedIncome', v)}
                    onReset={() => resetOverride(row.m, 'fixedIncome')}
                  />

                  {/* 一次性收入（彈窗） */}
                  {ONE_TIME_INCOME_CATS.map(cat => (
                    <ClickableCell
                      key={cat.key}
                      value={row[cat.rowKey]}
                      showValues={showValues}
                      onClick={() => setModal({ month: row.m, cat: cat.key, label: cat.label })}
                    />
                  ))}

                  {/* 收入小計 */}
                  <td className="px-3 py-2.5 text-right font-bold text-rose-700 bg-rose-50/20">
                    {fmt(row.totalInc)}
                  </td>

                  {/* 固定支出（可編輯） */}
                  <EditableFixedCell
                    defaultValue={row.defaultFixedExp}
                    override={ov?.fixedExpense}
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
                  <td className="px-3 py-2.5 text-right font-bold text-emerald-700 bg-emerald-50/20">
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
              <td className="px-3 py-3 text-right text-gray-700">{fmtOpt(totals.dividend)}</td>
              <td className="px-3 py-3 text-right text-gray-700">{fmtOpt(totals.bonus)}</td>
              <td className="px-3 py-3 text-right text-gray-700">{fmtOpt(totals.otherInc)}</td>
              <td className="px-3 py-3 text-right text-rose-800 bg-rose-50">{fmt(totals.totalInc)}</td>
              <td className="px-3 py-3 text-right text-gray-700">{fmt(totals.fixedExp)}</td>
              <td className="px-3 py-3 text-right text-gray-700">{fmtOpt(totals.oneTimeExp)}</td>
              <td className="px-3 py-3 text-right text-emerald-800 bg-emerald-50">{fmt(totals.totalExp)}</td>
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
