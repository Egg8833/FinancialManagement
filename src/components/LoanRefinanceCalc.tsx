'use client';

import { useState } from 'react';
import { Calculator, TrendingDown, ChevronDown, ChevronUp } from 'lucide-react';
import { useLoanContext } from '../context/LoanContext';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { estimateRefinance } from '../lib/refinance';
import { Field, inputClass } from './ui/Field';
import { AmountInput } from './ui/AmountInput';

export function LoanRefinanceCalc() {
  const f = useMoneyFormat();
  const { loans } = useLoanContext();
  const activeLoans = loans.filter(l => l.principal > 0 && l.loanType === 'installment' && l.remainingPeriods > 0);

  const [selectedId, setSelectedId] = useState<string>(activeLoans[0]?.id ?? '');
  const [newRate, setNewRate] = useState<string>('');
  const [fees, setFees] = useState<string>('');
  const [open, setOpen] = useState(false);

  const loan = activeLoans.find(l => l.id === selectedId);

  const result = loan && newRate ? estimateRefinance(loan, parseFloat(newRate), Number(fees) || 0) : null;
  const rateError = newRate !== '' && !result && '請輸入有效利率（0.1% - 30%）';
  const worthIt = !!result && result.netSaving > 0;

  if (activeLoans.length === 0) return null;

  return (
    <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden mt-6">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-indigo-500" />
          <span className="font-bold text-gray-900">貸款再融資試算</span>
          <span className="text-xs text-gray-400">— 換低利率能省多少？</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>

      {open && (
        <div className="px-6 pb-6 border-t border-gray-100 pt-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <Field label="選擇貸款">
              <select value={selectedId} onChange={e => setSelectedId(e.target.value)} className={inputClass()}>
                {activeLoans.map(l => (
                  <option key={l.id} value={l.id}>
                    {l.name}（{l.bank}）— {l.interestRate}% · 剩餘{l.remainingPeriods}期
                  </option>
                ))}
              </select>
            </Field>
            <Field label="新利率（%）" error={rateError}>
              <input
                type="number" inputMode="decimal" step="0.01" min="0.1" max="30"
                value={newRate}
                onChange={e => setNewRate(e.target.value)}
                placeholder="例：1.80"
                className={inputClass(rateError)}
              />
            </Field>
            <Field label="轉貸費用（選填）" hint="提前還款違約金、開辦費、設定費等合計">
              <AmountInput scale="daily" label="轉貸費用" value={fees} onChange={setFees} className={inputClass()} />
            </Field>
          </div>

          {loan && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-400 mb-1">現有月繳</p>
                <p className="text-lg font-black text-gray-800">NT${f.num(loan.monthlyPayment)}</p>
                <p className="text-xs text-gray-400 mt-0.5">{loan.interestRate}% 年利率</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-400 mb-1">剩餘本金</p>
                <p className="text-lg font-black text-gray-800">NT${f.num(loan.principal)}</p>
                <p className="text-xs text-gray-400 mt-0.5">剩餘 {loan.remainingPeriods} 期</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-4 col-span-2 sm:col-span-1">
                <p className="text-xs text-gray-400 mb-1">現有剩餘總利息</p>
                <p className="text-lg font-black text-gray-800">
                  {result ? `NT$${f.num(result.currentInterest)}` : '—'}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">依目前還款計劃</p>
              </div>
            </div>
          )}

          {result && (
            <div className={`rounded-xl p-5 ${worthIt ? 'bg-emerald-50 border border-emerald-100' : 'bg-amber-50 border border-amber-100'}`}>
              <div className="flex items-center gap-2 mb-4">
                <TrendingDown className={`w-4 h-4 ${worthIt ? 'text-emerald-600' : 'text-amber-600'}`} />
                <span className={`text-sm font-bold ${worthIt ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {worthIt ? '再融資節省分析' : result.interestSaving > 0 ? '注意：費用比省下的利息還多' : '注意：新利率沒有比較划算'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">新月繳金額</p>
                  <p className="text-base font-black text-gray-900">NT${f.num(result.newPayment)}</p>
                  <p className={`text-xs font-bold mt-0.5 ${result.monthlySaving > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {result.monthlySaving > 0 ? `每月省 ${f.num(result.monthlySaving)}` : `每月多 ${f.num(Math.abs(result.monthlySaving))}`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">新利率剩餘總利息</p>
                  <p className="text-base font-black text-gray-900">NT${f.num(result.newInterest)}</p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-xs text-gray-500 mb-0.5">{Number(fees) > 0 ? '扣掉費用後淨節省' : '利息節省（未扣費用）'}</p>
                  <p className={`text-2xl font-black ${worthIt ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {f.signedMoney(result.netSaving)}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {!worthIt ? '這個條件不建議轉貸'
                      : Number(fees) > 0 ? `約 ${result.breakEvenMonths} 個月後回本`
                      : '轉貸通常要付違約金與開辦費，填入上方費用會更準'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
