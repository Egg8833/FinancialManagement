"use client";
import { amountHint } from '../../lib/amountUnit';
import { inputClass } from '../ui/Field';
import { useState } from 'react';
import { Wallet, PackagePlus, RotateCcw, Settings2 } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import {
  simulatePledge,
  repaymentForTargetRatio,
  collateralForTargetRatio,
  PLEDGE_CALL_RATIO,
  PLEDGE_WARN_RATIO,
  type PledgeCallPrices,
} from '../../lib/pledgeCalc';
import { PledgeRatioBar, PledgeSimResult, PledgeTargetCalc, TARGET_MAX, TARGET_MIN } from './PledgeRatioParts';
import { pledgeStatusStyle as statusStyle } from './pledgeStatusStyle';
import { CollateralQuickSetup } from './CollateralQuickSetup';
import { PledgeCallPriceList } from './PledgeCallPriceList';

export function PledgeRatioCard({ platformName, totalBorrowValue, totalCollateralValueTWD, callPrices, unquoted }: {
  platformName: string;
  totalBorrowValue: number;
  totalCollateralValueTWD: number;
  callPrices: PledgeCallPrices | null;
  /** 查不到報價、市值先以成本估計的擔保品代號 */
  unquoted: string[];
}) {
  const { showValues } = useSettingsContext();
  const { stockQuotes } = useStockContext();
  const [dropPct, setDropPct] = useState(0);
  const [repayInput, setRepayInput] = useState('');
  const [addInput, setAddInput] = useState('');
  const [targetRatio, setTargetRatio] = useState(PLEDGE_WARN_RATIO);

  if (totalBorrowValue <= 0) return null;

  // 擔保品都還沒有報價(載入中或查詢失敗):不是「未設定」,也不能顯示 0%
  if (totalCollateralValueTWD <= 0 && unquoted.length > 0) {
    return (
      <div className="mt-4 bg-white rounded-2xl border border-gray-200 p-5 text-sm text-gray-500">
        {platformName} 的擔保品還沒有報價，取得報價後會顯示質押維持率。
      </div>
    );
  }

  // 有借款但尚未設定擔保品:維持率無意義,不顯示「追繳 0%」與模擬,只提示如何設定
  if (totalCollateralValueTWD <= 0) {
    return (
      <div className="mt-4 bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-gray-100 text-gray-500">
              <Settings2 className="w-3.5 h-3.5" /> 未設定擔保品
            </span>
            <span className="text-sm font-semibold text-gray-700">質押維持率</span>
            {platformName && <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{platformName}</span>}
          </div>
          <p className="text-3xl font-bold tabular-nums text-gray-300">—</p>
        </div>
        <CollateralQuickSetup platformName={platformName} />
      </div>
    );
  }

  const repayAmount = Math.max(0, Number(repayInput) || 0);
  const addCollateral = Math.max(0, Number(addInput) || 0);

  const now = simulatePledge(totalCollateralValueTWD, totalBorrowValue);
  const sim = simulatePledge(totalCollateralValueTWD, totalBorrowValue, { dropPct, repayAmount, addCollateral });
  const isSimulating = dropPct > 0 || repayAmount > 0 || addCollateral > 0;

  const nowStyle = statusStyle(now.status);
  const simStyle = statusStyle(sim.status);
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
  const hidden = (n: number) => (showValues ? fmt(n) : '****');

  // 目標維持率回推：以「跌幅後、未還款未補繳」的狀態為基準;輸入值夾在合理範圍內再計算
  const effectiveTarget = Math.min(Math.max(targetRatio, TARGET_MIN), TARGET_MAX);
  const droppedCollateral = totalCollateralValueTWD * (1 - dropPct / 100);
  const needRepay = repaymentForTargetRatio(droppedCollateral, totalBorrowValue, effectiveTarget);
  const needCollateral = collateralForTargetRatio(droppedCollateral, totalBorrowValue, effectiveTarget);


  const reset = () => { setDropPct(0); setRepayInput(''); setAddInput(''); };

  return (
    <div className={`mt-4 bg-white rounded-2xl border ${isSimulating ? 'border-violet-200' : nowStyle.border} p-5 transition-colors`}>

      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${nowStyle.badge} ${nowStyle.text}`}>
            <nowStyle.Icon className="w-3.5 h-3.5" />
            {nowStyle.label}
          </span>
          <span className="text-sm font-semibold text-gray-700">質押維持率</span>
          {platformName && <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{platformName}</span>}
        </div>
        <p className={`text-3xl font-bold tabular-nums ${nowStyle.text}`}>{now.ratio.toFixed(1)}%</p>
      </div>


      <div className="grid grid-cols-3 gap-3 mb-5">
        <div className="bg-gray-50 rounded-xl p-3">
          <p className="text-[10px] text-gray-400 mb-1">擔保品市值</p>
          <p className="text-sm font-bold text-gray-800 tabular-nums">{hidden(totalCollateralValueTWD)}</p>
          <p className="text-[10px] text-gray-400">TWD</p>
        </div>
        <div className="bg-gray-50 rounded-xl p-3">
          <p className="text-[10px] text-gray-400 mb-1">融資借款</p>
          <p className="text-sm font-bold text-gray-800 tabular-nums">{hidden(totalBorrowValue)}</p>
          <p className="text-[10px] text-gray-400">TWD</p>
        </div>
        <div className={`rounded-xl p-3 ${now.status === 'danger' ? 'bg-rose-50' : 'bg-emerald-50'}`}>
          <div className="flex items-center gap-1 mb-1 group relative">
            <p className="text-[10px] text-gray-400">{now.status === 'danger' ? '追繳缺口' : '安全緩衝'}</p>
            <span className="text-[10px] text-gray-300 cursor-default select-none">ⓘ</span>
            <div className="absolute bottom-full right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 mb-2 w-52 bg-gray-800 text-white text-[11px] leading-relaxed rounded-lg px-3 py-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-lg">
              {now.status === 'danger'
                ? `擔保品市值低於追繳門檻的差額。需補充此金額的擔保品，才能回到安全線 (維持率 ${PLEDGE_CALL_RATIO}%)。`
                : `擔保品市值跌超過此金額後，維持率將低於 ${PLEDGE_CALL_RATIO}% 並觸發追繳。數字越大代表越安全。`}
              <div className="absolute top-full right-4 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 border-4 border-transparent border-t-gray-800" />
            </div>
          </div>
          <p className={`text-sm font-bold tabular-nums ${now.status === 'danger' ? 'text-rose-600' : 'text-emerald-600'}`}>
            {showValues ? `${now.status === 'danger' ? '-' : '+'}${fmt(now.status === 'danger' ? now.shortage : now.buffer)}` : '****'}
          </p>
          <p className="text-[10px] text-gray-400">TWD</p>
        </div>
      </div>

      <PledgeRatioBar now={now} sim={sim} isSimulating={isSimulating} nowStyle={nowStyle} simStyle={simStyle} />

      {unquoted.length > 0 && (
        <p className="mb-5 text-sm text-amber-700">
          {unquoted.map(s => s.replace(/\.TWO?$/, '')).join('、')} 暫時查不到報價，市值先以買進成本估計，維持率僅供參考。
        </p>
      )}

      {callPrices && (
        <PledgeCallPriceList
          data={callPrices}
          names={Object.fromEntries(callPrices.holdings.map(h => [h.symbol, stockQuotes[h.symbol]?.shortName]))}
        />
      )}

      <div className="border-t border-gray-100 pt-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
            <span className="text-base">🧪</span> 情境模擬
          </span>
          {isSimulating && (
            <button onClick={reset} className="inline-flex items-center gap-1 text-[10px] text-violet-500 hover:text-violet-700 font-medium transition-colors">
              <RotateCcw className="w-3 h-3" /> 全部重置
            </button>
          )}
        </div>

        {/* 跌幅 */}
        <div className="mb-4">
          <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
            <span className="text-[11px] font-medium text-gray-500 flex items-center gap-1">📉 擔保品跌幅</span>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-bold tabular-nums ${dropPct > 0 ? 'text-violet-600' : 'text-gray-400'}`}>
                {dropPct === 0 ? '無' : `-${dropPct}%`}
              </span>
              {/* 拖曳滑桿時即時顯示模擬後的維持率,不必捲到下方結果區 */}
              <span
                aria-live="polite"
                className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full tabular-nums transition-colors ${simStyle.badge} ${simStyle.text}`}
              >
                <simStyle.Icon className="w-3 h-3" />
                維持率 {sim.isCleared ? '已還清' : `${sim.ratio.toFixed(1)}%`}
                {isSimulating && !sim.isCleared && (
                  <span className="font-medium opacity-75">
                    （{sim.ratio >= now.ratio ? '+' : ''}{(sim.ratio - now.ratio).toFixed(1)} pt）
                  </span>
                )}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mb-2">
            {[10, 20, 30, 40, 50].map(p => (
              <button key={p} onClick={() => setDropPct(p)} className={`px-2 py-1 text-[10px] font-bold rounded-md transition-colors ${dropPct === p ? 'bg-violet-500 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                -{p}%
              </button>
            ))}
            <button onClick={() => setDropPct(0)} className={`px-2 py-1 text-[10px] font-bold rounded-md transition-colors ${dropPct === 0 ? 'bg-gray-500 text-white' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}>重置</button>
          </div>
          <input type="range" min={0} max={60} step={1} value={dropPct} onChange={e => setDropPct(Number(e.target.value))} className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-violet-500 bg-gray-200" />
          <div className="flex justify-between text-[10px] text-gray-400 mt-1 px-0.5">
            <span>0%</span><span>-15%</span><span>-30%</span><span>-45%</span><span>-60%</span>
          </div>
        </div>

        {/* 手動還款 + 補繳擔保品 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div className={`rounded-xl border p-3 transition-colors ${repayAmount > 0 ? 'border-sky-200 bg-sky-50/60' : 'border-gray-100 bg-gray-50'}`}>
            <label className="text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5 text-sky-500" /> 還款（元）
            </label>
            <input
              type="number" min={0} inputMode="numeric" value={repayInput}
              onChange={e => setRepayInput(e.target.value)}
              placeholder="0"
              aria-label="還款（元）"
              className={inputClass()}
            />
            <p className="mt-1 text-xs text-right text-gray-500">{amountHint(repayInput, '元')}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[100000, 300000, 500000].map(v => (
                <button key={v} onClick={() => setRepayInput(String(repayAmount + v))} className="min-h-9 px-3 text-xs font-bold rounded-lg bg-sky-100 text-sky-600 hover:bg-sky-200 transition-colors">
                  +{v / 10000}萬
                </button>
              ))}
              <button onClick={() => setRepayInput(String(Math.round(totalBorrowValue)))} className="min-h-9 px-3 text-xs font-bold rounded-lg bg-sky-100 text-sky-600 hover:bg-sky-200 transition-colors">全部還清</button>
              {repayInput !== '' && (
                <button onClick={() => setRepayInput('')} className="min-h-9 px-3 text-xs font-bold rounded-lg bg-gray-100 text-gray-400 hover:bg-gray-200 transition-colors">清空</button>
              )}
            </div>
            {repayAmount > totalBorrowValue && (
              <p className="mt-2 text-[10px] text-sky-600">已超過借款餘額，以還清 {hidden(totalBorrowValue)} 計算。</p>
            )}
          </div>

          <div className={`rounded-xl border p-3 transition-colors ${addCollateral > 0 ? 'border-emerald-200 bg-emerald-50/60' : 'border-gray-100 bg-gray-50'}`}>
            <label className="text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1">
              <PackagePlus className="w-3.5 h-3.5 text-emerald-500" /> 補繳擔保品市值（元）
            </label>
            <input
              type="number" min={0} inputMode="numeric" value={addInput}
              onChange={e => setAddInput(e.target.value)}
              placeholder="0"
              aria-label="補繳擔保品市值（元）"
              className={inputClass()}
            />
            <p className="mt-1 text-xs text-right text-gray-500">{amountHint(addInput, '元')}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[100000, 300000, 500000].map(v => (
                <button key={v} onClick={() => setAddInput(String(addCollateral + v))} className="min-h-9 px-3 text-xs font-bold rounded-lg bg-emerald-100 text-emerald-600 hover:bg-emerald-200 transition-colors">
                  +{v / 10000}萬
                </button>
              ))}
              {addInput !== '' && (
                <button onClick={() => setAddInput('')} className="min-h-9 px-3 text-xs font-bold rounded-lg bg-gray-100 text-gray-400 hover:bg-gray-200 transition-colors">清空</button>
              )}
            </div>
            <p className="mt-2 text-[10px] text-gray-400">補繳的擔保品視為跌幅發生後才匯入，不隨跌幅縮水。</p>
          </div>
        </div>

        <PledgeTargetCalc
          targetRatio={targetRatio} setTargetRatio={setTargetRatio} effectiveTarget={effectiveTarget}
          needRepay={needRepay} needCollateral={needCollateral} totalBorrowValue={totalBorrowValue}
          dropPct={dropPct} hidden={hidden}
        />

        {isSimulating && (
          <PledgeSimResult
            now={now} sim={sim} simStyle={simStyle} dropPct={dropPct} repayAmount={repayAmount} addCollateral={addCollateral}
            totalBorrowValue={totalBorrowValue} totalCollateralValueTWD={totalCollateralValueTWD}
            showValues={showValues} fmt={fmt} hidden={hidden}
          />
        )}
      </div>
    </div>
  );
}
