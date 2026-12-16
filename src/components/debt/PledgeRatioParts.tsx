"use client";
import { AlertTriangle, AlertOctagon, ShieldCheck as ShieldOk } from 'lucide-react';
import {
  simulatePledge,
  repaymentForTargetRatio,
  collateralForTargetRatio,
  PLEDGE_CALL_RATIO,
  PLEDGE_WARN_RATIO,
} from '../../lib/pledgeCalc';
import { pledgeStatusStyle } from './pledgeStatusStyle';

type PledgeSim = ReturnType<typeof simulatePledge>;
type StatusStyle = ReturnType<typeof pledgeStatusStyle>;

export const TARGET_PRESETS = [PLEDGE_CALL_RATIO, PLEDGE_WARN_RATIO, 200];
export const TARGET_MIN = 100, TARGET_MAX = 500;

const BAR_MIN = 100, BAR_MAX = 250;
const toBarPct = (v: number) => Math.min(Math.max((v - BAR_MIN) / (BAR_MAX - BAR_MIN) * 100, 0), 100);

/** 維持率刻度條:目前位置、模擬位置、追繳線與警戒線 */
export function PledgeRatioBar({ now, sim, isSimulating, nowStyle, simStyle }: {
  now: PledgeSim; sim: PledgeSim; isSimulating: boolean; nowStyle: StatusStyle; simStyle: StatusStyle;
}) {
  const barPct    = toBarPct(now.ratio);
  const simBarPct = toBarPct(sim.ratio);
  const dangerPct = toBarPct(PLEDGE_CALL_RATIO);
  const warnPct   = toBarPct(PLEDGE_WARN_RATIO);

  return (
    <div className="mb-5">
      <div className="relative h-4 rounded-full overflow-visible bg-gray-100">
        <div className="absolute inset-0 rounded-full overflow-hidden flex">
          <div className="h-full bg-rose-200"  style={{ width: `${dangerPct}%` }} />
          <div className="h-full bg-amber-100" style={{ width: `${warnPct - dangerPct}%` }} />
          <div className="h-full bg-emerald-100 flex-1" />
        </div>
        {isSimulating && !sim.isCleared && (
          <>
            <div className="absolute top-0 bottom-0 w-0.5 bg-violet-400 opacity-60" style={{ left: `${simBarPct}%` }} />
            <div
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 bg-white transition-all ${simStyle.ring}`}
              style={{ left: `${simBarPct}%` }}
            />
          </>
        )}
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white shadow-md transition-all ${nowStyle.dot}`}
          style={{ left: `${barPct}%` }}
        />
        <div className="absolute top-0 bottom-0 w-0.5 bg-rose-400" style={{ left: `${dangerPct}%` }} />
        <div className="absolute top-0 bottom-0 w-0.5 bg-amber-400" style={{ left: `${warnPct}%` }} />
      </div>
      <div className="relative h-5 mt-1">
        <span className="absolute -translate-x-1/2 text-[10px] text-rose-500 font-medium" style={{ left: `${dangerPct}%` }}>
          ▲ {PLEDGE_CALL_RATIO}%<br />追繳線
        </span>
        <span className="absolute -translate-x-1/2 text-[10px] text-amber-500 font-medium" style={{ left: `${warnPct}%` }}>
          ▲ {PLEDGE_WARN_RATIO}%<br />警戒線
        </span>
      </div>
    </div>
  );
}

/** 目標維持率回推:要拉到指定維持率需還款或補繳多少 */
export function PledgeTargetCalc({ targetRatio, setTargetRatio, effectiveTarget, needRepay, needCollateral, totalBorrowValue, dropPct, hidden }: {
  targetRatio: number;
  setTargetRatio: (v: number) => void;
  effectiveTarget: number;
  needRepay: number;
  needCollateral: number;
  totalBorrowValue: number;
  dropPct: number;
  hidden: (n: number) => string;
}) {
  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 mb-4">
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <span className="text-[11px] font-medium text-gray-500">🎯 想把維持率拉到</span>
        <div className="flex items-center gap-1.5">
          {TARGET_PRESETS.map(t => (
            <button key={t} onClick={() => setTargetRatio(t)} className={`px-2 py-0.5 text-[10px] font-bold rounded transition-colors ${targetRatio === t ? 'bg-indigo-500 text-white' : 'bg-white text-indigo-500 border border-indigo-100 hover:bg-indigo-100'}`}>
              {t}%
            </button>
          ))}
          <input
            type="number" inputMode="decimal" min={TARGET_MIN} max={TARGET_MAX} value={targetRatio}
            onChange={e => setTargetRatio(Math.max(0, Number(e.target.value) || 0))}
            onBlur={() => setTargetRatio(effectiveTarget)}
            className="w-16 border border-indigo-100 rounded px-1.5 py-0.5 text-[11px] tabular-nums bg-white"
          />
          <span className="text-[11px] text-gray-400">%</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-white/80 rounded-lg p-2.5">
          <p className="text-[10px] text-gray-400 mb-0.5">需手動還款</p>
          <p className="text-sm font-bold text-sky-600 tabular-nums">{needRepay === 0 ? '已達標' : hidden(needRepay)}</p>
          {needRepay > 0 && needRepay >= totalBorrowValue && <p className="text-[10px] text-gray-400">需全部還清仍不足</p>}
        </div>
        <div className="bg-white/80 rounded-lg p-2.5">
          <p className="text-[10px] text-gray-400 mb-0.5">或需補繳擔保品市值</p>
          <p className="text-sm font-bold text-emerald-600 tabular-nums">{needCollateral === 0 ? '已達標' : hidden(needCollateral)}</p>
        </div>
      </div>
      <p className="mt-2 text-[10px] text-gray-400">
        以{dropPct > 0 ? `下跌 ${dropPct}% 後` : '目前'}的擔保品市值計算目標 {effectiveTarget}%，兩個方案二選一即可。
      </p>
    </div>
  );
}

/** 情境模擬結果:模擬後維持率、市值與借款變化,以及危險時的補救方案 */
export function PledgeSimResult({ now, sim, simStyle, dropPct, repayAmount, addCollateral, totalBorrowValue, totalCollateralValueTWD, showValues, fmt, hidden }: {
  now: PledgeSim;
  sim: PledgeSim;
  simStyle: StatusStyle;
  dropPct: number;
  repayAmount: number;
  addCollateral: number;
  totalBorrowValue: number;
  totalCollateralValueTWD: number;
  showValues: boolean;
  fmt: (n: number) => string;
  hidden: (n: number) => string;
}) {
  return (
    <div className={`rounded-xl border p-4 ${simStyle.bg} ${simStyle.border}`}>
      <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${simStyle.badge} ${simStyle.text}`}>
            <simStyle.Icon className="w-3 h-3" />
            {simStyle.label}
          </span>
          <span className="text-xs text-gray-500 flex flex-wrap gap-x-2">
            {dropPct > 0 && <span>持股下跌 <span className="font-bold text-violet-600">{dropPct}%</span></span>}
            {repayAmount > 0 && <span>還款 <span className="font-bold text-sky-600">{hidden(Math.min(repayAmount, totalBorrowValue))}</span></span>}
            {addCollateral > 0 && <span>補繳 <span className="font-bold text-emerald-600">{hidden(addCollateral)}</span></span>}
          </span>
        </div>
        <div className="text-right">
          <span className={`text-2xl font-bold tabular-nums ${simStyle.text}`}>
            {sim.isCleared ? '已還清' : `${sim.ratio.toFixed(1)}%`}
          </span>
          {!sim.isCleared && (
            <p className={`text-[10px] font-medium tabular-nums ${sim.ratio >= now.ratio ? 'text-emerald-600' : 'text-rose-500'}`}>
              {sim.ratio >= now.ratio ? '▲ +' : '▼ '}{(sim.ratio - now.ratio).toFixed(1)} pt（原 {now.ratio.toFixed(1)}%）
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white/70 rounded-lg p-2.5">
          <p className="text-[10px] text-gray-400 mb-0.5">模擬擔保品市值</p>
          <p className={`text-xs font-bold tabular-nums ${simStyle.text}`}>{hidden(sim.collateralValue)}</p>
          <p className="text-[10px] text-gray-400">
            TWD{' '}
            {sim.collateralValue !== totalCollateralValueTWD && (
              <span className={sim.collateralValue < totalCollateralValueTWD ? 'text-rose-500' : 'text-emerald-600'}>
                {sim.collateralValue < totalCollateralValueTWD ? '▼ ' : '▲ '}
                {hidden(Math.abs(totalCollateralValueTWD - sim.collateralValue))}
              </span>
            )}
          </p>
        </div>
        <div className="bg-white/70 rounded-lg p-2.5">
          <p className="text-[10px] text-gray-400 mb-0.5">模擬借款餘額</p>
          <p className="text-xs font-bold text-gray-700 tabular-nums">{hidden(sim.borrowValue)}</p>
          <p className="text-[10px] text-gray-400">
            TWD{' '}
            {sim.borrowValue !== totalBorrowValue
              ? <span className="text-emerald-600">▼ {hidden(totalBorrowValue - sim.borrowValue)}</span>
              : <span>（不變）</span>}
          </p>
        </div>
        <div className="bg-white/70 rounded-lg p-2.5">
          <p className="text-[10px] text-gray-400 mb-0.5">{sim.status === 'danger' ? '追繳缺口' : '安全緩衝'}</p>
          <p className={`text-xs font-bold tabular-nums ${sim.status === 'danger' ? 'text-rose-600' : 'text-emerald-600'}`}>
            {showValues ? `${sim.status === 'danger' ? '-' : '+'}${fmt(sim.status === 'danger' ? sim.shortage : sim.buffer)}` : '****'}
          </p>
          <p className="text-[10px] text-gray-400">TWD</p>
        </div>
      </div>

      {sim.status === 'danger' && !sim.isCleared && (
        <div className="mt-4 pt-4 border-t border-rose-200/50">
          <p className="text-xs font-bold text-rose-700 mb-2 flex items-center gap-1.5">
            <AlertOctagon className="w-4 h-4" /> 這個情境下還需要補多少
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white/80 rounded-lg p-3 border border-rose-100">
              <p className="text-[10px] text-gray-500 mb-1">方案 A：再手動還款</p>
              <p className="text-sm font-bold text-rose-600">{hidden(repaymentForTargetRatio(sim.collateralValue, sim.borrowValue, PLEDGE_CALL_RATIO))} TWD</p>
              <p className="text-[10px] text-gray-400 mt-0.5">還款後維持率回升至 {PLEDGE_CALL_RATIO}%</p>
            </div>
            <div className="bg-white/80 rounded-lg p-3 border border-rose-100">
              <p className="text-[10px] text-gray-500 mb-1">方案 B：再補繳擔保品</p>
              <p className="text-sm font-bold text-rose-600">{hidden(collateralForTargetRatio(sim.collateralValue, sim.borrowValue, PLEDGE_CALL_RATIO))} TWD</p>
              <p className="text-[10px] text-gray-400 mt-0.5">匯入後維持率回升至 {PLEDGE_CALL_RATIO}%</p>
            </div>
          </div>
          <p className="mt-3 text-[10px] text-rose-500/80 leading-relaxed italic">
            * 建議預留更多緩衝，若要回升至 {PLEDGE_WARN_RATIO}% 警戒線，需補充約 {hidden(collateralForTargetRatio(sim.collateralValue, sim.borrowValue, PLEDGE_WARN_RATIO))} TWD 市值之股票。
          </p>
        </div>
      )}
      {sim.status === 'warn' && (
        <p className="mt-3 text-xs text-amber-600 bg-amber-100 rounded-lg px-3 py-2 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          此情境下維持率落在警戒區間。建議預留更多擔保品或再還款 {hidden(repaymentForTargetRatio(sim.collateralValue, sim.borrowValue, PLEDGE_WARN_RATIO))} TWD。
        </p>
      )}
      {sim.isCleared && (
        <p className="mt-3 text-xs text-emerald-700 bg-emerald-100 rounded-lg px-3 py-2 flex items-center gap-1.5">
          <ShieldOk className="w-3.5 h-3.5 shrink-0" />
          借款已全部還清，此情境下無追繳風險。
        </p>
      )}
    </div>
  );
}
