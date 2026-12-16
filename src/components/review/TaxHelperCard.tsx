"use client";

import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import { useStickyState } from '../../hooks/useStickyState';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useSettingsContext } from '../../context/SettingsContext';
import { useTaxEstimate } from '../../hooks/useTaxEstimate';
import { taxRulesFor } from '../../lib/incomeTax';
import { localDateStr } from '../../lib/dateUtils';

/**
 * 年度回顧:報稅小幫手。股利、保費、存款利息、房貸利息由網站資料帶入,
 * 薪資與家庭狀況由使用者填(只存在這台裝置,與股票股利分頁共用),估算列舉 vs 標準扣除與應納稅額。
 */
export function TaxHelperCard({ year }: { year: number }) {
  const f = useMoneyFormat();
  const { showValues } = useSettingsContext();
  const [open, setOpen] = useStickyState<boolean>(false, 'compass-tax-helper-open');
  const {
    profile: saved, update: set, data, mortgageIds, mortgageInterest,
    interestIncome, interestIsOverride, setInterestOverride, hasSalary, result,
  } = useTaxEstimate(year);
  const { dividends, insurancePremiums, loans } = data;
  const rules = taxRulesFor(year);
  const isPastYear = year < Number(localDateStr().slice(0, 4));
  const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-right tabular-nums outline-none focus:border-indigo-400';
  const amountType = showValues ? 'number' : 'password';

  return (
    <section className="no-print bg-white border border-gray-100 rounded-2xl shadow-sm">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full flex items-center gap-3 px-5 py-4 text-left">
        <Calculator className="w-5 h-5 text-indigo-500 shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-gray-900">報稅小幫手（{year} 年所得）</span>
          <span className="block text-xs text-gray-500 mt-0.5">
            {hasSalary
              ? <>建議採<b className="text-indigo-700">{result.useItemized ? '列舉扣除' : '標準扣除'}</b>、股利<b className="text-indigo-700">{result.dividend.better === 'combined' ? '合併計稅' : '分開計稅'}</b>，預估{result.tax < 0 ? `退稅 ${f.money(-result.tax)}` : `應納 ${f.money(result.tax)}`}</>
              : '用網站裡的股利、保費、房貸利息，估算列舉還是標準扣除划算、要繳多少稅'}
          </span>
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-1 space-y-5 border-t border-gray-50">
          {/* 使用者填 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4">
            <label className="col-span-2 md:col-span-1 text-xs text-gray-500">
              申報身分
              <select value={saved.married ? 'm' : 's'} onChange={e => set('married', e.target.value === 'm')} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
                <option value="s">單身</option>
                <option value="m">與配偶合併申報</option>
              </select>
            </label>
            <label className="text-xs text-gray-500">
              受扶養人數
              <input type="number" inputMode="numeric" min={0} max={20} value={saved.dependents} onChange={e => set('dependents', e.target.value)} className={`mt-1 ${input}`} />
            </label>
            {rules.minorChildBonus && Number(saved.dependents) > 0 && (
              <label className="text-xs text-gray-500">
                其中未成年子女
                <input type="number" inputMode="numeric" min={0} max={20} value={saved.minorChildren} onChange={e => set('minorChildren', e.target.value)} className={`mt-1 ${input}`} />
              </label>
            )}
            <label className="text-xs text-gray-500">
              滿 70 歲人數（含本人）
              <input type="number" inputMode="numeric" min={0} max={20} value={saved.seniors} onChange={e => set('seniors', e.target.value)} className={`mt-1 ${input}`} />
            </label>
            <label className="text-xs text-gray-500">
              本人全年薪資
              <input type={amountType} inputMode="numeric" value={saved.salary} onChange={e => set('salary', e.target.value.replace(/[^0-9]/g, ''))} placeholder="例：900000" className={`mt-1 ${input}`} />
            </label>
            {saved.married && (
              <label className="text-xs text-gray-500">
                配偶全年薪資
                <input type={amountType} inputMode="numeric" value={saved.spouseSalary} onChange={e => set('spouseSalary', e.target.value.replace(/[^0-9]/g, ''))} className={`mt-1 ${input}`} />
              </label>
            )}
            <label className="text-xs text-gray-500">
              其他列舉扣除（醫藥、捐贈）
              <input type={amountType} inputMode="numeric" value={saved.otherItemized} onChange={e => set('otherItemized', e.target.value.replace(/[^0-9]/g, ''))} placeholder="選填" className={`mt-1 ${input}`} />
            </label>
          </div>
          <p className="text-[11px] text-gray-400 -mt-3">薪資等資料只存在這台裝置，不會上傳。</p>

          {/* 網站帶入 */}
          <div>
            <p className="text-xs font-semibold text-gray-600 mb-2">從網站資料帶入</p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
              <Row label="國內股利" value={f.money(dividends)} />
              <li className="flex justify-between items-center gap-3 border-b border-gray-50 py-1">
                <span className="text-gray-600">
                  存款利息
                  <span className="block text-[11px] text-gray-400">
                    {interestIsOverride ? '自填金額' : `以目前存款估算${isPastYear ? '（過去年度請依扣繳憑單填寫）' : ''}`}
                  </span>
                </span>
                <input
                  type={amountType}
                  inputMode="numeric"
                  value={interestIsOverride ? String(interestIncome) : ''}
                  onChange={e => setInterestOverride(e.target.value)}
                  placeholder={f.dec(data.interestEstimate)}
                  aria-label="存款利息"
                  className="w-32 border border-gray-200 rounded-lg px-2 py-1 text-sm text-right tabular-nums outline-none focus:border-indigo-400"
                />
              </li>
              <Row label="保單保費" value={f.money(insurancePremiums)} />
              <Row label="自用住宅房貸利息" value={f.money(mortgageInterest)} />
            </ul>
            {loans.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <span className="text-xs text-gray-500">哪些是自用住宅房貸：</span>
                {loans.map(l => (
                  <label key={l.id} className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mortgageIds.includes(l.id)}
                      onChange={e => set('mortgageIds', e.target.checked ? [...mortgageIds, l.id] : mortgageIds.filter(id => id !== l.id))}
                      className="w-3.5 h-3.5 accent-indigo-600"
                    />
                    {l.name}（利息 {f.money(l.interest)}）
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* 扣除額比較 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Option title="標準扣除" best={!result.useItemized} value={f.money(result.standard)} lines={[saved.married ? '有配偶' : '單身']} />
            <Option
              title="列舉扣除" best={result.useItemized} value={f.money(result.itemized.total)}
              lines={[
                `保險費 ${f.money(result.itemized.insurance)}（每人上限 ${f.money(rules.insurancePerPerson)}）`,
                `房貸利息 ${f.money(result.itemized.mortgage)}（先扣儲蓄投資特別扣除，上限 ${f.money(rules.mortgageInterestCap)}）`,
                ...(result.itemized.other ? [`其他 ${f.money(result.itemized.other)}`] : []),
              ]}
            />
          </div>

          {hasSalary ? (
            <div className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-900 space-y-1">
              <p>
                綜合所得淨額（不含股利）<b className="tabular-nums">{f.money(result.netIncome)}</b>；
                股利<b>{result.dividend.better === 'combined' ? '合併計稅' : '分開計稅'}</b>較省
                {result.dividend.saving > 0 && <>（少繳 {f.money(result.dividend.saving)}）</>}。
              </p>
              <p className="text-base">
                預估{result.tax < 0 ? '可退稅' : '應納稅額'}：<b className="tabular-nums">{f.money(Math.abs(result.tax))}</b>
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-500">填入本人全年薪資後，會估算綜合所得淨額與應納稅額。</p>
          )}

          <p className="text-[11px] text-gray-400 leading-relaxed">
            依 {rules.rocYear} 年度規定粗估：免稅額每人 {f.money(rules.exemption)}（{rules.minorChildBonus && '受扶養未成年子女、'}年滿 70 歲者 {f.money(rules.exemption * 1.5)}）、薪資特別扣除每人 {f.money(rules.salaryDeduction)}、
            儲蓄投資特別扣除 {f.money(rules.savingsDeduction)}。未計入基本生活費差額、幼兒學前／長照／身障等特別扣除、
            海外所得與最低稅負制；保費以全部保單計，實際須為本人、配偶或受扶養親屬的保單。實際稅額以財政部報稅系統為準。
          </p>
        </div>
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex justify-between gap-3 border-b border-gray-50 py-1">
      <span className="text-gray-600">{label}</span>
      <span className="tabular-nums font-medium text-gray-900">{value}</span>
    </li>
  );
}

function Option({ title, best, value, lines }: { title: string; best: boolean; value: string; lines: string[] }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${best ? 'border-indigo-300 bg-indigo-50/60' : 'border-gray-100 bg-gray-50'}`}>
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-gray-800">{title}</span>
        {best && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-600 text-white">較划算</span>}
      </div>
      <p className="text-lg font-bold text-gray-900 mt-1 tabular-nums">{value}</p>
      {lines.map(l => <p key={l} className="text-xs text-gray-500 mt-0.5">{l}</p>)}
    </div>
  );
}
