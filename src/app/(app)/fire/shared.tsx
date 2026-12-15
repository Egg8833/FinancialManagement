import { useId } from 'react';
import { useMoneyFormat } from '../../../hooks/useMoneyFormat';
import { MASK, grouped } from '../../../lib/moneyFormat';

export function SliderInput({ label, value, onChange, min, max, step, format }: {
  label: string; value: number; onChange: (v: number) => void;
  min: number; max: number; step: number; format: (v: number) => string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-gray-600">{label}</span>
        <span className="font-bold text-gray-900">{format(value)}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        aria-label={label} aria-valuetext={format(value)}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-indigo-600"
      />
      <div className="flex justify-between text-xs text-gray-400">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>
    </div>
  );
}

/**
 * 數字輸入框。sensitive(個人金額)在「隱藏金額」時以密碼樣式顯示(圓點),仍可直接輸入修改,
 * 避免畫面上露出淨資產等數字。金額(有 prefix)在下方顯示千分位與「萬」換算(5492265 不易讀),
 * 輸入框本身維持原始數字,游標與選取才不會因為逗號跳動。
 */
export function NumberInput({ label, value, onChange, prefix, sensitive = false }: {
  label: string; value: number; onChange: (v: number) => void; prefix?: string; sensitive?: boolean;
}) {
  const id = useId();
  const { show } = useMoneyFormat();
  const masked = sensitive && !show;
  const hint = prefix && !masked && Math.abs(value) >= 1000
    ? `= ${grouped(value, 2)}${Math.abs(value) >= 10_000 ? `（約 ${grouped(value / 10_000, 1)} 萬）` : ''}`
    : '';
  return (
    <div>
      <label htmlFor={id} className="text-sm text-gray-600 block mb-1">{label}</label>
      <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden focus-within:border-indigo-400">
        {prefix && (
          <span className="px-3 bg-gray-50 text-gray-400 text-sm border-r border-gray-200 h-10 flex items-center">
            {prefix}
          </span>
        )}
        <input
          id={id}
          type={masked ? 'password' : 'number'}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={e => onChange(Number(e.target.value.replace(/[^\d.-]/g, '')) || 0)}
          className="flex-1 px-3 py-2 text-sm outline-none bg-white"
        />
      </div>
      {hint && <p className="mt-1 text-xs text-gray-500 text-right tabular-nums">{hint}</p>}
    </div>
  );
}

/** 退休年齡沒有大於目前年齡時的提醒(此時試算結果沒有意義) */
export function RetirementAgeNote({ currentAge, targetRetirementAge }: { currentAge: number; targetRetirementAge: number }) {
  if (targetRetirementAge > currentAge) return null;
  return <p role="alert" className="text-xs text-rose-600">目標退休年齡要大於目前年齡，試算才有意義。</p>;
}

/** 依隱藏金額開關的 formatTWD(圖表座標、提示框等沒有 formatAmount 可用的地方) */
export function useFormatTWD(): (v: number) => string {
  const f = useMoneyFormat();
  return (v: number) => (f.show ? formatTWD(v) : MASK);
}

export function formatTWD(v: number): string {
  if (v >= 100_000_000) return `${(v / 100_000_000).toFixed(1)} 億`;
  if (v >= 10_000) return `${(v / 10_000).toFixed(0)} 萬`;
  return v.toLocaleString('en-US');
}
