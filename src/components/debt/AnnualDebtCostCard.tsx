"use client";

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Receipt } from 'lucide-react';
import { useLoanContext } from '../../context/LoanContext';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { localDateStr } from '../../lib/dateUtils';
import { annualDebtCost } from '../../lib/annualDebtCost';

/** 負債頁:某一年質押付出的利息、信貸付出的金額(推算) */
export function AnnualDebtCostCard() {
  // 含已還清的借款:還清前付出的利息仍要計入
  const { allLoans: loans, allStakingItems: stakingItems } = useLoanContext();
  const f = useMoneyFormat();
  const today = localDateStr();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [open, setOpen] = useState(false);

  const c = useMemo(() => annualDebtCost(stakingItems, loans, year, today), [stakingItems, loans, year, today]);
  const isThisYear = year === thisYear;
  const isEmpty = c.pledge.length === 0 && c.loans.length === 0;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-10">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Receipt className="w-5 h-5 text-rose-500" />
          <h3 className="font-bold text-gray-900">年度借款成本</h3>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setYear(y => y - 1)} className="p-1.5 hover:bg-gray-100 rounded-lg" aria-label="上一年">
            <ChevronLeft className="w-4 h-4 text-gray-500" />
          </button>
          <span className="text-sm font-bold text-gray-700 w-16 text-center tabular-nums">{year} 年</span>
          <button onClick={() => setYear(y => y + 1)} className="p-1.5 hover:bg-gray-100 rounded-lg" aria-label="下一年">
            <ChevronRight className="w-4 h-4 text-gray-500" />
          </button>
        </div>
      </div>

      {isEmpty ? (
        <p className="text-sm text-gray-400 py-4 text-center">{year} 年沒有質押借款或信貸還款</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-xl bg-indigo-50 p-4">
              <p className="text-xs text-indigo-700 font-semibold">質押利息{isThisYear ? '（全年預估）' : ''}</p>
              <p className="text-xl font-bold text-indigo-700 mt-1">{f.num(c.pledgeInterest)}</p>
              {isThisYear && <p className="text-xs text-indigo-500 mt-1">截至今天已付約 {f.num(c.pledgeInterestToDate)}</p>}
            </div>
            <div className="rounded-xl bg-rose-50 p-4">
              <p className="text-xs text-rose-700 font-semibold">信貸還款{isThisYear ? '（全年）' : ''}</p>
              <p className="text-xl font-bold text-rose-700 mt-1">{f.num(c.loanPayment)}</p>
              <p className="text-xs text-rose-500 mt-1">
                其中利息 {f.num(c.loanInterest)}・本金 {f.num(c.loanPrincipal)}
              </p>
              {isThisYear && <p className="text-xs text-rose-500">截至今天已繳 {f.num(c.loanPaymentToDate)}</p>}
            </div>
            <div className="rounded-xl bg-gray-50 p-4">
              <p className="text-xs text-gray-600 font-semibold">利息合計</p>
              <p className="text-xl font-bold text-gray-900 mt-1">{f.num(c.totalInterest)}</p>
              <p className="text-xs text-gray-500 mt-1">質押利息 + 信貸利息（不含本金）</p>
            </div>
          </div>

          <button
            onClick={() => setOpen(v => !v)}
            className="mt-3 text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
            aria-expanded={open}
          >
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />} 各筆明細
          </button>

          {open && (
            <div className="mt-3 space-y-4 text-sm tabular-nums">
              {c.pledge.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-gray-500 mb-1">質押借款</p>
                  <div className="divide-y divide-gray-50">
                    {c.pledge.map(r => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
                        <span className="text-gray-700 min-w-0 truncate">
                          {r.name} <span className="text-gray-400 text-xs">{r.platform}</span>
                          {r.closedDate && <span className="ml-1.5 px-1.5 py-px rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">{r.closedDate} 還清</span>}
                        </span>
                        <span className="text-xs text-gray-500">
                          期初本金 {f.num(r.principal)} × {r.rate}% × {r.days} 天
                          {r.repaid > 0 && <>・年內還款 {f.num(r.repaid)}</>}
                        </span>
                        <span className="font-semibold text-indigo-700 w-24 text-right">{f.num(r.interest)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {c.loans.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-gray-500 mb-1">信貸</p>
                  <div className="divide-y divide-gray-50">
                    {c.loans.map(r => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
                        <span className="text-gray-700 min-w-0 truncate">
                          {r.name} <span className="text-gray-400 text-xs">{r.bank}</span>
                          {r.closedDate && <span className="ml-1.5 px-1.5 py-px rounded text-[10px] font-bold bg-emerald-100 text-emerald-700">{r.closedDate} 還清</span>}
                        </span>
                        <span className="text-xs text-gray-500">
                          {r.periods} 期・利息 {f.num(r.interest)}
                          {r.payoff > 0 && <>・提前清償 {f.num(r.payoff)}</>}
                        </span>
                        <span className="font-semibold text-rose-700 w-24 text-right">{f.num(r.payment)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-gray-400 mt-3">
            依借款資料推算：質押以「每日本金 × 年利率 ÷ 365」累計（部分還款後本金變少；還清的算到還清日前一天）；
            信貸依攤還表加總當年度各期，提前還清的剩餘本金計入還清當年。用「還款／已還清」記錄的借款會保留；直接刪除的不會列入。
          </p>
        </>
      )}
    </div>
  );
}
