"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, X } from 'lucide-react';
import { apiTry } from '../../lib/apiClient';
import { localDateStr } from '../../lib/dateUtils';
import { dividendToolResult, lastYearPayments, splitPayments, type DividendToolResult } from '../../lib/dividendTool';
import { LATEST_TAX_YEAR } from '../../lib/incomeTax';
import { NHI_THRESHOLD } from '../../lib/performanceCalc';
import { LOT_SIZE } from '../../lib/stockUtils';
import { FIELD, TW_CODE, money, num } from './toolFormat';

type Payout = { date: string; dividendPerShare: number };
type Row = { id: number; code: string; lots: string; name: string; history: Payout[]; lookup: 'idle' | 'loading' | 'done' };

const MAX_ROWS = 10;
const emptyRow = (id: number): Row => ({ id, code: '', lots: '', name: '', history: [], lookup: 'idle' });
const TIMES = [{ n: 1, label: '一年 1 次' }, { n: 2, label: '半年 1 次' }, { n: 4, label: '每季 1 次' }, { n: 12, label: '每月 1 次' }];

export function DividendTaxCalculator() {
  const [mode, setMode] = useState<'total' | 'holdings'>('total');
  const [totalWan, setTotalWan] = useState('20');
  const [times, setTimes] = useState(4);
  const [rows, setRows] = useState<Row[]>([emptyRow(1)]);
  const [salaryWan, setSalaryWan] = useState('90');
  const [spouseWan, setSpouseWan] = useState('');
  const [married, setMarried] = useState(false);
  const [dependents, setDependents] = useState('0');

  const patchRow = (id: number, patch: Partial<Row>) =>
    setRows(prev => prev.map(r => (r.id === id ? { ...r, ...patch } : r)));

  const payments = mode === 'total'
    ? splitPayments(Math.round(num(totalWan) * 10_000), times)
    : rows.flatMap(r => lastYearPayments(r.history, Math.round(num(r.lots) * LOT_SIZE), localDateStr()));
  const result = dividendToolResult({
    payments, year: LATEST_TAX_YEAR, married,
    salary: num(salaryWan) * 10_000, spouseSalary: num(spouseWan) * 10_000, dependents: num(dependents),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <form onSubmit={e => e.preventDefault()} aria-label="股利與所得" className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-6">
        <fieldset>
          <legend className="text-base font-bold">股利</legend>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="mode" checked={mode === 'total'} onChange={() => setMode('total')} className="w-4 h-4 accent-indigo-600" />
              直接填全年股利
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="mode" checked={mode === 'holdings'} onChange={() => setMode('holdings')} className="w-4 h-4 accent-indigo-600" />
              用持股估算
            </label>
          </div>

          {mode === 'total' ? (
            <div className="mt-4 grid grid-cols-2 gap-4">
              <label className="block text-sm text-gray-600">
                全年股利（萬元）
                <input type="number" inputMode="decimal" min="0" step="any" value={totalWan} onChange={e => setTotalWan(e.target.value)} className={FIELD} />
              </label>
              <label className="block text-sm text-gray-600">
                多久領一次
                <select value={times} onChange={e => setTimes(Number(e.target.value))} className={FIELD}>
                  {TIMES.map(t => <option key={t.n} value={t.n}>{t.label}</option>)}
                </select>
              </label>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-gray-500">輸入台股代號和張數，會用最近一年的配息紀錄估算。零股可填小數，例如 500 股填 0.5。</p>
              {rows.map((row, i) => (
                <HoldingRow
                  key={row.id}
                  row={row}
                  index={i}
                  onPatch={patch => patchRow(row.id, patch)}
                  onRemove={rows.length > 1 ? () => setRows(prev => prev.filter(r => r.id !== row.id)) : undefined}
                />
              ))}
              {rows.length < MAX_ROWS && (
                <button
                  type="button"
                  onClick={() => setRows(prev => [...prev, emptyRow(Math.max(...prev.map(r => r.id)) + 1)])}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
                >
                  <Plus className="w-4 h-4" /> 再加一檔
                </button>
              )}
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend className="text-base font-bold">所得與家庭</legend>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <label className="block text-sm text-gray-600">
              全年薪資（萬元）
              <input type="number" inputMode="decimal" min="0" step="any" value={salaryWan} onChange={e => setSalaryWan(e.target.value)} className={FIELD} />
            </label>
            <label className="block text-sm text-gray-600">
              申報身分
              <select value={married ? 'm' : 's'} onChange={e => setMarried(e.target.value === 'm')} className={FIELD}>
                <option value="s">單身</option>
                <option value="m">與配偶合併申報</option>
              </select>
            </label>
            {married && (
              <label className="block text-sm text-gray-600">
                配偶全年薪資（萬元）
                <input type="number" inputMode="decimal" min="0" step="any" value={spouseWan} onChange={e => setSpouseWan(e.target.value)} className={FIELD} />
              </label>
            )}
            <label className="block text-sm text-gray-600">
              扶養人數
              <input type="number" inputMode="numeric" min="0" max="20" value={dependents} onChange={e => setDependents(e.target.value)} className={FIELD} />
            </label>
          </div>
        </fieldset>
      </form>

      <section aria-label="試算結果" className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6">
        {result
          ? <Result result={result} />
          : <p className="text-sm text-gray-500">填入股利後，這裡會顯示哪種計稅方式比較省，以及實際到手多少。</p>}
        <div className="mt-6 pt-5 border-t border-gray-100">
          <Link href="/stocks" className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700">
            用資產羅盤記錄持股與股利 <ArrowRight className="w-4 h-4" />
          </Link>
          <p className="mt-2 text-sm text-gray-500">免費，不登入也能用。填好持股和買進日期後，會自動整理每次配息。</p>
        </div>
      </section>
    </div>
  );
}

function HoldingRow({ row, index, onPatch, onRemove }: {
  row: Row;
  index: number;
  onPatch: (patch: Partial<Row>) => void;
  onRemove?: () => void;
}) {
  const changeCode = (raw: string) => {
    const code = raw.trim().toUpperCase();
    onPatch({ code, name: '', history: [], lookup: TW_CODE.test(code) ? 'loading' : 'idle' });
  };
  const perShare = lastYearPayments(row.history, 1_000_000, localDateStr()).map(n => n / 1_000_000);
  const perShareTotal = perShare.reduce((s, n) => s + n, 0);

  return (
    <div>
      <div className="flex items-start gap-2">
        <div className="grid grid-cols-2 gap-3 flex-1 min-w-0">
          <label className="block text-sm text-gray-600">
            股票代號
            <input type="text" autoComplete="off" value={row.code} placeholder="如 0056" onChange={e => changeCode(e.target.value)} className={FIELD} />
          </label>
          <label className="block text-sm text-gray-600">
            張數
            <input type="number" inputMode="decimal" min="0" step="any" value={row.lots} onChange={e => onPatch({ lots: e.target.value })} className={FIELD} />
          </label>
        </div>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`移除第 ${index + 1} 檔`} className="mt-7 p-2 text-gray-400 hover:text-rose-600">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      {row.lookup !== 'idle' && (
        <p className="mt-1.5 text-sm text-gray-500" role="status">
          {row.lookup === 'loading' && '查詢配息中…'}
          {row.lookup === 'done' && (perShare.length > 0
            ? `${row.name || row.code}，最近一年配息 ${perShare.length} 次，每股共 ${perShareTotal.toLocaleString('zh-TW', { maximumFractionDigits: 3 })} 元`
            : '查不到最近一年的配息，可以改用「直接填全年股利」')}
        </p>
      )}
      {row.lookup === 'loading' && <DividendLookup key={row.code} code={row.code} onPatch={onPatch} />}
    </div>
  );
}

/** 停止輸入後查一次配息紀錄:先查上市,沒有再查上櫃。換代號時由 key 重新掛載,舊查詢作廢 */
function DividendLookup({ code, onPatch }: { code: string; onPatch: (patch: Partial<Row>) => void }) {
  useEffect(() => {
    let cancelled = false;
    // 固定從去年 1 月 1 日查起,同一檔全站共用快取
    const from = `${Number(localDateStr().slice(0, 4)) - 1}-01-01`;
    const history = (symbol: string) => apiTry<Payout[]>('/api/dividends', { query: { symbol, from } });
    const timer = setTimeout(async () => {
      const nameQuery = apiTry<{ name?: string }>('/api/twse-name', { query: { code } });
      let payouts = await history(`${code}.TW`);
      if (!payouts?.length && !cancelled) payouts = await history(`${code}.TWO`);
      const name = (await nameQuery)?.name ?? '';
      if (!cancelled) onPatch({ lookup: 'done', history: payouts ?? [], name });
    }, 500);
    return () => { cancelled = true; clearTimeout(timer); };
    // 只在代號改變時查詢;onPatch 每次 render 都是新函式,但行為相同(函式型更新)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  return null;
}

const taxText = (n: number) => (n < 0 ? `可退 ${money(-n)} 元` : `${money(n)} 元`);

function Result({ result }: { result: DividendToolResult }) {
  const { dividends, tax, extraTax, nhi, nhiCount, takeHome } = result;
  const { better, saving, combinedTax, separateTax } = tax.dividend;
  const options = [
    { key: 'combined', label: '合併計稅', value: combinedTax },
    { key: 'separate', label: '分開計稅', value: separateTax },
  ];

  return (
    <>
      <div aria-live="polite">
        <p className="text-sm text-gray-600">比較省的方式</p>
        <p data-testid="better-option" className="text-4xl font-bold text-gray-900">{better === 'combined' ? '合併計稅' : '分開計稅'}</p>
        <p className="mt-2 text-base">
          {saving > 0 ? <>比另一種少繳 <strong className="tabular-nums">{money(saving)}</strong> 元。</> : '兩種方式稅額相同。'}
        </p>
      </div>

      <table className="mt-5 w-full text-sm tabular-nums">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-200">
            <th className="py-2 font-medium">計稅方式</th>
            <th className="py-2 font-medium text-right">全年應繳所得稅</th>
          </tr>
        </thead>
        <tbody>
          {options.map(o => (
            <tr key={o.key} className={`border-b border-gray-100 last:border-0 ${o.key === better ? 'font-bold' : ''}`}>
              <td className="py-2">{o.label}</td>
              <td className="py-2 text-right">{taxText(o.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="mt-6 text-sm font-bold">股利實際到手</h3>
      <dl className="mt-2 text-sm tabular-nums space-y-2">
        <Line label="全年股利" value={`${money(dividends)} 元`} />
        <Line
          label={extraTax < 0 ? '因為股利少繳的所得稅' : '因為股利多繳的所得稅'}
          value={`${extraTax < 0 ? '＋' : '－'}${money(Math.abs(extraTax))} 元`}
        />
        <Line
          label={nhiCount > 0 ? `健保補充保費（${nhiCount} 次達 ${NHI_THRESHOLD / 10_000} 萬元）` : `健保補充保費（每次都未達 ${NHI_THRESHOLD / 10_000} 萬元）`}
          value={nhi > 0 ? `－${money(nhi)} 元` : '0 元'}
        />
        <div className="flex justify-between gap-3 pt-2 border-t border-gray-200 text-base font-bold">
          <dt>到手</dt><dd data-testid="take-home">{money(takeHome)} 元</dd>
        </div>
      </dl>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-600">{label}</dt>
      <dd className="whitespace-nowrap">{value}</dd>
    </div>
  );
}
