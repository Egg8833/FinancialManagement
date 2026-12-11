"use client";

import { useState } from 'react';
import Link from 'next/link';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import type { DividendRecord } from '../../../types';
import { useStickyState } from '../../../hooks/useStickyState';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { useTaxEstimate } from '../../../hooks/useTaxEstimate';
import {
  domesticDividends, DIVIDEND_CREDIT_CAP, SEPARATE_RATE,
} from '../../../lib/dividendTax';
import { dividendTakeHome } from '../../../lib/dividendTakeHome';
import { taxRulesFor } from '../../../lib/incomeTax';

/** 股利所得稅:合併計稅(8.5% 抵減)與分開計稅(28%)比較,並算出扣掉稅與補充保費後的實際到手金額 */
export function DividendTaxCard({ records, currentYear, month }: { records: DividendRecord[]; currentYear: number; month: number }) {
  const f = useMoneyFormat();
  // 5 月報稅季之前預設試算去年(要申報的那一年)
  const [year, setYear] = useState(month <= 5 ? currentYear - 1 : currentYear);
  const [open, setOpen] = useStickyState<boolean>(false, 'compass-dividend-tax-open');
  // 其他所得沿用年度回顧「報稅小幫手」填的薪資與扣除額(只填一次)
  const estimate = useTaxEstimate(year);
  const dividends = estimate.data.dividends;
  const result = estimate.result.dividend;
  const ready = estimate.hasSalary;
  const net = dividendTakeHome(records, year, estimate.result.netIncome, estimate.result.tax);

  if (dividends === 0 && domesticDividends(records, currentYear) === 0 && domesticDividends(records, currentYear - 1) === 0) return null;

  const tax = (n: number) => (n < 0 ? `退稅 ${f.money(-n)}` : f.money(n));

  return (
    <div className="bg-white border border-gray-100 shadow-sm rounded-xl">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <Calculator className="w-4 h-4 text-indigo-500 shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-gray-800">股利所得稅與實際到手</span>
          <span className="block text-xs text-gray-500 mt-0.5">
            {ready
              ? <>{year} 年建議<b className="text-indigo-700">{result.better === 'combined' ? '合併計稅' : '分開計稅'}</b>，可少繳 {f.money(result.saving)}{net.cash > 0 && <>；扣掉稅費後到手 <b className="text-indigo-700">{f.money(net.takeHome)}</b></>}</>
              : '比較合併計稅與分開計稅，並算出股利實際到手多少'}
          </span>
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-gray-50 pt-4">
          <div className="flex flex-wrap items-start gap-4">
            <div>
              <label htmlFor="dividend-tax-year" className="block text-xs text-gray-500 mb-1">所得年度</label>
              <select id="dividend-tax-year" value={year} onChange={e => setYear(Number(e.target.value))} className="border rounded-lg p-2 text-sm bg-white">
                <option value={currentYear - 1}>{currentYear - 1} 年</option>
                <option value={currentYear}>{currentYear} 年（至今）</option>
              </select>
            </div>
            {ready && (
              <div>
                <p className="text-xs text-gray-500 mb-1">股利以外的綜合所得淨額</p>
                <p className="text-sm font-semibold py-2">{f.money(estimate.result.netIncome)}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-gray-500 mb-1">{year} 年國內股利</p>
              <p className="text-sm font-semibold py-2">{f.money(dividends)}</p>
            </div>
          </div>
          {!ready && (
            <p className="text-sm text-gray-600 bg-indigo-50 rounded-lg px-3 py-2">
              要比較兩種計稅方式，需要知道股利以外的所得。請先到
              <Link href="/review" className="text-indigo-600 font-semibold hover:underline mx-1">年度回顧的報稅小幫手</Link>
              填寫薪資與家庭狀況（只填一次，這裡會自動帶入）。
            </p>
          )}
          {ready && (<>
          <p className="text-xs text-gray-400 -mt-2">
            綜合所得淨額依報稅小幫手的薪資、免稅額與扣除額計算，要修改請到年度回顧。
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Option
              title="合併計稅"
              best={result.better === 'combined'}
              value={tax(result.combinedTax)}
              detail={`股利併入所得課累進稅，再抵減 8.5%（本例 ${f.money(result.credit)}，上限 ${f.money(DIVIDEND_CREDIT_CAP)}）`}
            />
            <Option
              title="分開計稅"
              best={result.better === 'separate'}
              value={f.money(result.separateTax)}
              detail={`其他所得課累進稅，股利單獨以 ${(SEPARATE_RATE * 100).toFixed(0)}% 計稅`}
            />
          </div>

          {net.cash > 0 && (
            <dl aria-label="股利實際到手" className="rounded-xl border border-gray-100 px-4 py-3 text-sm space-y-1.5 tabular-nums">
              <NetRow label={`${year} 年台股現金股利`} value={f.money(net.cash)} />
              <NetRow
                label={net.extraTax < 0 ? '因為股利少繳的所得稅' : '因為股利多繳的所得稅'}
                value={`${net.extraTax < 0 ? '+' : '−'} ${f.money(Math.abs(net.extraTax))}`}
              />
              <NetRow label="健保補充保費" value={`− ${f.money(net.nhi)}`} />
              <div className="flex justify-between gap-3 border-t border-gray-100 pt-2 text-base font-bold text-gray-900">
                <dt>實際到手</dt>
                <dd>{f.money(net.takeHome)}</dd>
              </div>
            </dl>
          )}

          <p className="text-xs text-gray-500">
            股利併入後的最高邊際稅率為 <b>{(result.marginalWithDividends * 100).toFixed(0)}%</b>。一般來說邊際稅率 30% 以下選合併計稅較省，40% 時分開計稅較省；30% 級距要實際算過。
          </p>
          </>)}
          <p className="text-[11px] text-gray-400 leading-relaxed">
            依 {taxRulesFor(year).rocYear} 年度規定估算，只計台幣計價的股利（股票股利以面額計），美股等海外股利屬海外所得，不在此試算。
            所得稅以較省的計稅方式計算，股票股利也會計稅，但不列入到手金額。未計入最低稅負制與其他抵減，實際稅額以財政部報稅系統為準。
          </p>
          <p className="text-xs">
            <Link href="/review" className="text-indigo-600 hover:underline">到「年度回顧」的報稅小幫手</Link>
            <span className="text-gray-400">：一併算保險費、房貸利息的列舉扣除與應納稅額。</span>
          </p>
        </div>
      )}
    </div>
  );
}

function NetRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-600">{label}</dt>
      <dd className="font-medium text-gray-900">{value}</dd>
    </div>
  );
}

function Option({ title, best, value, detail }: { title: string; best: boolean; value: string; detail: string }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${best ? 'border-indigo-300 bg-indigo-50/60' : 'border-gray-100 bg-gray-50'}`}>
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-gray-800">{title}</span>
        {best && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-600 text-white">較省</span>}
      </div>
      <p className="text-lg font-bold text-gray-900 mt-1 tabular-nums">{value}</p>
      <p className="text-xs text-gray-500 mt-0.5">{detail}</p>
    </div>
  );
}
