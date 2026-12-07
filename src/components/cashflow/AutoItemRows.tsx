"use client";
import { useMemo } from 'react';
import { useLoanContext } from '../../context/LoanContext';
import { useSettingsContext } from '../../context/SettingsContext';
import type { LoanItem } from '../../types';
import { isBorrow } from '../../lib/stakingType';
import { useInterestIncome } from '../../hooks/useInterestIncome';
import { useBillsContext } from '../../context/BillsContext';
import { premiumsInMonth } from '../../lib/insurance';

/** 有年利率的資產(活存、定存等)每月利息,自動計入收入 */
export function AutoStakingIncomeRow() {
  const { showValues } = useSettingsContext();
  const total = useInterestIncome();
  if (total === 0) return null;
  return (
    <div className="px-4 py-3 flex items-center justify-between bg-rose-50/50">
      <div>
        <span className="text-sm font-medium text-gray-700">存款利息</span>
        <span className="ml-2 px-1 py-0.5 bg-rose-100 text-rose-600 text-[9px] font-bold rounded uppercase animate-pulse">Auto</span>
      </div>
      <span className="font-bold text-rose-700 text-sm tabular-nums">
        {showValues ? Math.round(total).toLocaleString('en-US') : '****'}
      </span>
    </div>
  );
}

export function AutoStakingExpenseRow() {
  const { showValues } = useSettingsContext();
  const { stakingItems } = useLoanContext();
  const total = useMemo(() => stakingItems
    .filter(i => isBorrow(i))
    .reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [stakingItems]);
  if (total === 0) return null;
  return (
    <div className="px-4 py-3 flex items-center justify-between bg-emerald-50/50">
      <div>
        <span className="text-sm font-medium text-gray-700">質押利息支出</span>
        <span className="ml-2 px-1 py-0.5 bg-emerald-100 text-emerald-500 text-[9px] font-bold rounded uppercase animate-pulse">Auto</span>
      </div>
      <span className="font-bold text-emerald-700 text-sm tabular-nums">
        {showValues ? Math.round(total).toLocaleString('en-US') : '****'}
      </span>
    </div>
  );
}

export function AutoLoanExpenseRows() {
  const { showValues } = useSettingsContext();
  const { loans } = useLoanContext();
  const active = loans.filter((l: LoanItem) => l.principal > 0);
  if (active.length === 0) return null;
  return (
    <>
      {active.map((loan: LoanItem) => (
        <div key={loan.id} className="px-4 py-3 flex items-center justify-between bg-emerald-50/30">
          <div>
            <span className="text-sm font-medium text-gray-700">{loan.name}（{loan.bank}）月繳</span>
            <span className="ml-2 px-1 py-0.5 bg-emerald-100 text-emerald-500 text-[9px] font-bold rounded uppercase animate-pulse">Auto</span>
          </div>
          <span className="font-bold text-emerald-700 text-sm tabular-nums">
            {showValues ? loan.monthlyPayment.toLocaleString('en-US') : '****'}
          </span>
        </div>
      ))}
    </>
  );
}

/** 保單頁的保費:只在繳費的月份列入支出(年繳出現在繳費那個月) */
export function AutoPremiumExpenseRows({ monthKey }: { monthKey: string }) {
  const { showValues } = useSettingsContext();
  const { insurancePolicies } = useBillsContext();
  const due = useMemo(() => insurancePolicies
    .map(p => ({ p, amount: premiumsInMonth([p], monthKey) }))
    .filter(x => x.amount > 0), [insurancePolicies, monthKey]);
  if (due.length === 0) return null;
  return (
    <>
      {due.map(({ p, amount }) => (
        <div key={p.id} className="px-4 py-3 flex items-center justify-between bg-emerald-50/30">
          <div>
            <span className="text-sm font-medium text-gray-700">{p.name}{p.insurer ? `（${p.insurer}）` : ''}保費</span>
            <span className="ml-2 px-1 py-0.5 bg-emerald-100 text-emerald-500 text-[9px] font-bold rounded uppercase animate-pulse">Auto</span>
          </div>
          <span className="font-bold text-emerald-700 text-sm tabular-nums">
            {showValues ? amount.toLocaleString('en-US') : '****'}
          </span>
        </div>
      ))}
    </>
  );
}
