"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Plus, X } from 'lucide-react';
import { apiTry } from '../../lib/apiClient';
import { PLEDGE_CALL_RATIO, PLEDGE_WARN_RATIO } from '../../lib/pledgeCalc';
import { pledgeToolResult, type PledgeToolResult } from '../../lib/pledgeTool';
import { savePledgeDraft } from '../../lib/pledgeDraft';
import { pledgeStatusStyle } from '../debt/pledgeStatusStyle';
import { PledgeRatioBar } from '../debt/PledgeRatioParts';

type Lookup = 'idle' | 'loading' | 'found' | 'missing';
type Row = { id: number; code: string; symbol: string; name: string; lots: string; price: string; lookup: Lookup };

const MAX_ROWS = 8;
/** 台股代號:4~6 碼數字,可接一個英文字母(例如 00679B) */
const TW_CODE = /^\d{4,6}[A-Z]?$/;

const emptyRow = (id: number): Row => ({ id, code: '', symbol: '', name: '', lots: '', price: '', lookup: 'idle' });
/** 一開始就有結果可看:10 張 × 100 元、借 60 萬 */
const EXAMPLE_ROW: Row = { ...emptyRow(1), lots: '10', price: '100' };

const num = (s: string) => Math.max(0, Number(s) || 0);
const money = (n: number) => Math.round(n).toLocaleString('zh-TW');
const priceText = (n: number) => n.toLocaleString('zh-TW', { maximumFractionDigits: 2 });

const FIELD = 'mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-base tabular-nums bg-white outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

export function PledgeCalculator() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([EXAMPLE_ROW]);
  const [borrowWan, setBorrowWan] = useState('60');
  const [rate, setRate] = useState('2.5');
  const [saveError, setSaveError] = useState('');

  const patchRow = (id: number, patch: Partial<Row>) =>
    setRows(prev => prev.map(r => (r.id === id ? { ...r, ...patch } : r)));

  const holdings = rows.map(r => ({ symbol: r.symbol, lots: num(r.lots), price: num(r.price) }));
  const borrow = Math.round(num(borrowWan) * 10_000);
  const result = pledgeToolResult({ holdings, borrow, ratePct: num(rate) });

  const save = () => {
    const filled = rows.filter(r => r.code || num(r.lots) > 0);
    if (filled.length === 0 || filled.some(r => !r.symbol || !Number.isInteger(num(r.lots)) || num(r.lots) < 1 || num(r.price) <= 0)) {
      setSaveError('請先填好每一檔的股票代號、張數（整數）和股價。');
      return;
    }
    const ok = savePledgeDraft({
      borrow, ratePct: num(rate),
      holdings: filled.map(r => ({ symbol: r.symbol, lots: num(r.lots), price: num(r.price) })),
    });
    if (!ok) { setSaveError('瀏覽器不允許暫存資料，請直接到資產羅盤手動輸入。'); return; }
    router.push('/debt');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <form
        onSubmit={e => e.preventDefault()}
        aria-label="質押條件"
        className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 space-y-6"
      >
        <fieldset>
          <legend className="text-base font-bold">擔保品</legend>
          <p className="text-sm text-gray-500 mt-1">輸入台股代號會自動帶入最近股價，也可以自己改。</p>
          <div className="mt-4 space-y-5">
            {rows.map((row, i) => (
              <HoldingFields
                key={row.id}
                row={row}
                index={i}
                onPatch={patch => { patchRow(row.id, patch); setSaveError(''); }}
                onRemove={rows.length > 1 ? () => setRows(prev => prev.filter(r => r.id !== row.id)) : undefined}
              />
            ))}
          </div>
          {rows.length < MAX_ROWS && (
            <button
              type="button"
              onClick={() => setRows(prev => [...prev, emptyRow(Math.max(...prev.map(r => r.id)) + 1)])}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
            >
              <Plus className="w-4 h-4" /> 再加一檔
            </button>
          )}
        </fieldset>

        <fieldset className="grid grid-cols-2 gap-4">
          <legend className="text-base font-bold mb-3">借款</legend>
          <label className="block text-sm text-gray-600">
            借款金額（萬元）
            <input type="number" inputMode="decimal" min="0" step="any" value={borrowWan} onChange={e => setBorrowWan(e.target.value)} className={FIELD} />
          </label>
          <label className="block text-sm text-gray-600">
            年利率（%）
            <input type="number" inputMode="decimal" min="0" step="any" value={rate} onChange={e => setRate(e.target.value)} className={FIELD} />
          </label>
        </fieldset>
      </form>

      <section aria-label="試算結果" className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6">
        {result
          ? <Result result={result} rows={rows} />
          : <p className="text-sm text-gray-500">填入張數、股價和借款金額後，這裡會顯示維持率。</p>}

        <div className="mt-6 pt-5 border-t border-gray-100">
          <button
            type="button"
            onClick={save}
            disabled={!result}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            存進資產羅盤，每天追蹤維持率 <ArrowRight className="w-4 h-4" />
          </button>
          {saveError
            ? <p role="alert" className="mt-2 text-sm text-rose-600">{saveError}</p>
            : <p className="mt-2 text-sm text-gray-500">免費，不登入也能用。下一步會先讓你確認再存。</p>}
        </div>
      </section>
    </div>
  );
}

function HoldingFields({ row, index, onPatch, onRemove }: {
  row: Row;
  index: number;
  onPatch: (patch: Partial<Row>) => void;
  onRemove?: () => void;
}) {
  const changeCode = (raw: string) => {
    const code = raw.trim().toUpperCase();
    const valid = TW_CODE.test(code);
    // 查到報價前先當成上市(.TW);查到上櫃報價時會改成 .TWO
    onPatch({ code, symbol: valid ? `${code}.TW` : '', name: '', lookup: valid ? 'loading' : 'idle' });
  };

  return (
    <div>
      <div className="flex items-start gap-2">
        <div className="grid grid-cols-3 gap-3 flex-1 min-w-0">
          <label className="block text-sm text-gray-600">
            股票代號
            <input type="text" autoComplete="off" value={row.code} placeholder="如 0050" onChange={e => changeCode(e.target.value)} className={FIELD} />
          </label>
          <label className="block text-sm text-gray-600">
            張數
            <input type="number" inputMode="numeric" min="0" value={row.lots} onChange={e => onPatch({ lots: e.target.value })} className={FIELD} />
          </label>
          <label className="block text-sm text-gray-600">
            股價（元）
            <input type="number" inputMode="decimal" min="0" step="any" value={row.price} onChange={e => onPatch({ price: e.target.value })} className={FIELD} />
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
          {row.lookup === 'loading' && '查詢股價中…'}
          {row.lookup === 'found' && `${row.name || row.symbol}，已帶入最近股價`}
          {row.lookup === 'missing' && '查不到股價，請自行輸入'}
        </p>
      )}
      {row.lookup === 'loading' && <QuoteLookup key={row.code} code={row.code} onPatch={onPatch} />}
    </div>
  );
}

/** 停止輸入後查一次報價;上市與上櫃一起查,哪個有報價就用哪個。換代號時由 key 重新掛載,舊查詢作廢 */
function QuoteLookup({ code, onPatch }: { code: string; onPatch: (patch: Partial<Row>) => void }) {
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const candidates = [`${code}.TW`, `${code}.TWO`];
      const quotes = await apiTry<Record<string, { price?: number; shortName?: string } | undefined>>(
        '/api/quote', { query: { symbols: candidates.join(',') } });
      if (cancelled) return;
      const symbol = candidates.find(s => quotes?.[s]?.price);
      if (!symbol) { onPatch({ lookup: 'missing' }); return; }
      const quote = quotes![symbol]!;
      onPatch({ lookup: 'found', symbol, name: quote.shortName ?? '', price: String(quote.price) });
    }, 500);
    return () => { cancelled = true; clearTimeout(timer); };
    // 只在代號改變時查詢;onPatch 每次 render 都是新函式,但行為相同(函式型更新)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  return null;
}

function Result({ result, rows }: { result: PledgeToolResult; rows: Row[] }) {
  const { now, dropPctToCall, callPrices, monthlyInterest, repayToWarn, collateralToWarn, collateral, scenarios } = result;
  const style = pledgeStatusStyle(now.status);
  const single = rows.length === 1;

  return (
    <>
      <div aria-live="polite">
        <p className="text-sm text-gray-600">目前維持率</p>
        <p className="flex items-baseline gap-3">
          <span data-testid="pledge-ratio" className={`text-5xl font-bold tabular-nums ${style.text}`}>{now.ratio.toFixed(1)}%</span>
          <span className={`px-2.5 py-1 rounded-lg text-sm font-bold ${style.badge} ${style.text}`}>{style.label}</span>
        </p>
        <p className="mt-3 text-base">
          {now.status === 'danger' ? (
            <>已低於追繳線，距離 {PLEDGE_CALL_RATIO}% 還差 <strong className="tabular-nums">{money(now.shortage)}</strong> 元市值。</>
          ) : single ? (
            <>股價再跌 <strong className="tabular-nums">{dropPctToCall.toFixed(1)}%</strong>，到 <strong className="tabular-nums">{priceText(callPrices[0])}</strong> 元時會碰到追繳線。</>
          ) : (
            <>擔保品一起再跌 <strong className="tabular-nums">{dropPctToCall.toFixed(1)}%</strong> 時會碰到追繳線。</>
          )}
        </p>
      </div>

      <div className="mt-6 mb-8">
        <PledgeRatioBar now={now} sim={now} isSimulating={false} nowStyle={style} simStyle={style} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div><dt className="text-gray-500">擔保品市值</dt><dd className="text-base font-semibold tabular-nums">{money(collateral)} 元</dd></div>
        <div><dt className="text-gray-500">每月利息</dt><dd className="text-base font-semibold tabular-nums">{money(monthlyInterest)} 元</dd></div>
      </dl>

      {!single && callPrices.length > 0 && (
        <div className="mt-5 text-sm">
          <h3 className="font-bold">碰到追繳線時的股價</h3>
          <ul className="mt-1.5 space-y-1">
            {rows.map((r, i) => num(r.lots) > 0 && num(r.price) > 0 && (
              <li key={r.id} className="flex justify-between gap-3 tabular-nums">
                <span>{r.name || r.code || `第 ${i + 1} 檔`}</span>
                <span>{priceText(num(r.price))} → <strong>{priceText(callPrices[i])}</strong> 元</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {repayToWarn > 0 && (
        <div className={`mt-5 rounded-xl p-4 text-sm ${style.bg}`}>
          <p className="font-bold">想回到 {PLEDGE_WARN_RATIO}%，二選一：</p>
          <ul className="mt-1.5 space-y-1 tabular-nums">
            <li>還款 <strong>{money(repayToWarn)}</strong> 元</li>
            <li>或補繳市值 <strong>{money(collateralToWarn)}</strong> 元的擔保品</li>
          </ul>
        </div>
      )}

      <h3 className="mt-6 text-sm font-bold">如果股價下跌</h3>
      <table className="mt-2 w-full text-sm tabular-nums">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-200">
            <th className="py-2 font-medium">跌幅</th>
            <th className="py-2 font-medium">維持率</th>
            <th className="py-2 font-medium text-right">距離 {PLEDGE_CALL_RATIO}% 還差</th>
          </tr>
        </thead>
        <tbody>
          {scenarios.map(({ dropPct, sim }) => {
            const s = pledgeStatusStyle(sim.status);
            return (
              <tr key={dropPct} className="border-b border-gray-100 last:border-0">
                <td className="py-2">跌 {dropPct}%</td>
                <td className={`py-2 font-semibold ${s.text}`}>{sim.ratio.toFixed(1)}% <span className="ml-1 font-normal">{s.label}</span></td>
                <td className="py-2 text-right">{sim.shortage > 0 ? `${money(sim.shortage)} 元` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
