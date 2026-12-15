"use client";

import type { MonthCashflow } from '../../lib/cashflowCalc';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { SAVINGS_GOOD, SAVINGS_MIN } from '../../lib/healthScore';

/**
 * 收支頁頂部的本月摘要(各分頁共用):收入、支出拆成「每月固定 / 本月一次性 / 自動帶入」,
 * 一眼看出錢是固定開銷還是這個月臨時多出來的。
 */
export function MonthlySummaryCard({ cf }: { cf: MonthCashflow }) {
  const f = useMoneyFormat();
  const savingsRate = cf.income > 0 ? Math.round((cf.net / cf.income) * 100) : 0;
  const parts = (items: [string, number][]) => items.filter(([, v]) => v !== 0);

  const incomeParts = parts([['每月固定', cf.fixedIncome], ['本月一次性', cf.oneTimeIncome], ['存款利息', cf.interestIncome]]);
  const expenseParts = parts([
    ['每月固定', cf.fixedExpense], ['本月一次性', cf.oneTimeExpense],
    ['貸款月付', cf.loanPayments], ['質押利息', cf.borrowInterest], ['保費', cf.premiums],
  ]);

  return (
    <div className="rounded-2xl bg-linear-to-r from-blue-50 to-indigo-50 border border-blue-100 p-4 sm:p-5 mb-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Column label="收入" value={f.money(cf.income)} tone="text-red-600" parts={incomeParts} fmt={f.money} />
        <Column label="支出" value={f.money(cf.expense)} tone="text-green-700" parts={expenseParts} fmt={f.money} />
        <div>
          <p className="text-xs text-gray-500 mb-0.5">結餘</p>
          <p className={`text-xl font-bold tabular-nums ${cf.net >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{f.money(cf.net)}</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-gray-500">儲蓄率</span>
            <div className="w-20 bg-gray-200 rounded-full h-1.5">
              <div
                className={`h-1.5 rounded-full ${savingsRate >= SAVINGS_GOOD * 100 ? 'bg-green-500' : savingsRate >= SAVINGS_MIN * 100 ? 'bg-yellow-500' : 'bg-red-500'}`}
                style={{ width: `${Math.min(100, Math.max(0, savingsRate))}%` }}
              />
            </div>
            <span className={`text-xs font-bold ${savingsRate >= SAVINGS_GOOD * 100 ? 'text-green-700' : savingsRate >= SAVINGS_MIN * 100 ? 'text-yellow-700' : 'text-red-700'}`}>
              {savingsRate}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Column({ label, value, tone, parts, fmt }: {
  label: string; value: string; tone: string; parts: [string, number][]; fmt: (n: number) => string;
}) {
  return (
    <div>
      <p className="text-xs text-gray-500 mb-0.5">{label}</p>
      <p className={`text-xl font-bold tabular-nums ${tone}`}>{value}</p>
      {parts.length > 1 && (
        <ul className="mt-1.5 space-y-0.5">
          {parts.map(([name, v]) => (
            <li key={name} className="flex justify-between gap-3 text-xs text-gray-500 max-w-56">
              <span>{name}</span>
              <span className="tabular-nums">{fmt(v)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
