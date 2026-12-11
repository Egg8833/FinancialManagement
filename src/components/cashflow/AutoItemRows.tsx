"use client";
import { useMemo } from 'react';
import { useLoanContext } from '../../context/LoanContext';
import type { LoanItem } from '../../types';
import { useInterestIncome } from '../../hooks/useInterestIncome';
import { useBillsContext } from '../../context/BillsContext';
import { premiumsInMonth } from '../../lib/insurance';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

/** 標示「由其他頁自動帶入」的項目 */
function AutoBadge() {
  return (
    <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-600" title="由其他頁的資料自動帶入，不用自己填">自動</span>
  );
}

/** 有年利率的資產(活存、定存等)每月利息,自動計入收入 */
export function AutoInterestIncomeRow() {
  const mf = useMoneyFormat();
  const total = useInterestIncome();
  if (total === 0) return null;
  return (
    <div className="px-4 py-3 flex items-center justify-between bg-rose-50/50">
      <div>
        <span className="text-sm font-medium text-gray-700">存款利息</span>
        <AutoBadge />
      </div>
      <span className="font-bold text-rose-700 text-sm tabular-nums">
        {mf.num(total)}
      </span>
    </div>
  );
}

export function AutoPledgeExpenseRow() {
  const mf = useMoneyFormat();
  const { pledgeItems } = useLoanContext();
  const total = useMemo(() => pledgeItems
    .reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [pledgeItems]);
  if (total === 0) return null;
  return (
    <div className="px-4 py-3 flex items-center justify-between bg-emerald-50/50">
      <div>
        <span className="text-sm font-medium text-gray-700">質押利息支出</span>
        <AutoBadge />
      </div>
      <span className="font-bold text-emerald-700 text-sm tabular-nums">
        {mf.num(total)}
      </span>
    </div>
  );
}

export function AutoLoanExpenseRows() {
  const mf = useMoneyFormat();
  const { loans } = useLoanContext();
  const active = loans.filter((l: LoanItem) => l.principal > 0);
  if (active.length === 0) return null;
  return (
    <>
      {active.map((loan: LoanItem) => (
        <div key={loan.id} className="px-4 py-3 flex items-center justify-between bg-emerald-50/30">
          <div>
            <span className="text-sm font-medium text-gray-700">{loan.name}（{loan.bank}）月繳</span>
            <AutoBadge />
          </div>
          <span className="font-bold text-emerald-700 text-sm tabular-nums">
            {mf.num(loan.monthlyPayment)}
          </span>
        </div>
      ))}
    </>
  );
}

/** 保單頁的保費:只在繳費的月份列入支出(年繳出現在繳費那個月) */
export function AutoPremiumExpenseRows({ monthKey }: { monthKey: string }) {
  const mf = useMoneyFormat();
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
            <AutoBadge />
          </div>
          <span className="font-bold text-emerald-700 text-sm tabular-nums">
            {mf.num(amount)}
          </span>
        </div>
      ))}
    </>
  );
}
