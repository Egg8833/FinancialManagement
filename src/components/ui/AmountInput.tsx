"use client";

import { useState } from 'react';
import { useStickyState } from '../../hooks/useStickyState';
import {
  amountHint, isUnusuallyLarge, sanitizeAmountText, unitTextToYuan, yuanToUnitText, type AmountUnit,
} from '../../lib/amountUnit';

/** daily = 日常收支、保費、月付(預設元,金額過大時提醒);large = 房產、貸款本金、保額(預設萬) */
export type AmountScale = 'daily' | 'large';

const SCALE: Record<AmountScale, { unit: AmountUnit; key: string }> = {
  daily: { unit: '元', key: 'compass-amount-unit-daily' },
  large: { unit: '萬', key: 'compass-amount-unit-large' },
};

interface AmountInputProps {
  /** 金額（元），字串形式以便表示「尚未輸入」 */
  value: string;
  /** 回傳金額（元）字串；清空時為 '' */
  onChange: (yuan: string) => void;
  scale?: AmountScale;
  /** 欄位名稱,給螢幕報讀用 */
  label?: string;
  className?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  onEscape?: () => void;
  /** 換算提示浮在輸入框下方、不佔版面高度；用於與其他控制項 items-center 同列時，避免輸入框被擠歪 */
  floatingHint?: boolean;
}

/**
 * 金額輸入框：日常金額預設「元」、大筆金額預設「萬」，右側「元｜萬」看得出目前單位，
 * 下方即時顯示換算後的金額。兩種金額各自記住上次選的單位，不互相影響。
 */
export function AmountInput({
  value, onChange, scale = 'daily', label = '金額', className = '', placeholder, autoFocus, onEnter, onEscape, floatingHint,
}: AmountInputProps) {
  const [unit, setUnit] = useStickyState<AmountUnit>(SCALE[scale].unit, SCALE[scale].key);
  const [text, setText] = useState(() => yuanToUnitText(value, unit));

  const handleText = (raw: string) => {
    const next = sanitizeAmountText(raw);
    setText(next);
    onChange(unitTextToYuan(next, unit));
  };

  const switchUnit = (next: AmountUnit) => {
    setUnit(next);
    setText(yuanToUnitText(value, next));
  };

  const large = scale === 'daily' && isUnusuallyLarge(value);
  const hint = large ? `金額很大，確定是 ${amountHint(value, '元').slice(2)}元嗎？` : amountHint(value, unit);

  return (
    <div className={floatingHint ? 'relative' : undefined}>
      <div className="relative">
        <input
          type="text"
          inputMode="decimal"
          value={text}
          onChange={e => handleText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') onEnter?.();
            else if (e.key === 'Escape') onEscape?.();
          }}
          placeholder={placeholder ?? (unit === '萬' ? '例：3.5' : '例：1500')}
          autoFocus={autoFocus}
          className={`${className} pr-17`}
          aria-label={`${label}（單位：${unit}）`}
        />
        <span role="group" aria-label="金額單位" className="absolute right-1 top-1/2 -translate-y-1/2 flex rounded-md bg-gray-100 p-0.5">
          {(['元', '萬'] as const).map(u => (
            <button
              key={u}
              type="button"
              onClick={() => switchUnit(u)}
              aria-pressed={unit === u}
              className={`w-7 py-1 text-xs font-semibold rounded leading-none ${unit === u ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500'}`}
            >
              {u}
            </button>
          ))}
        </span>
      </div>
      {hint && (
        <p className={`text-xs text-right tabular-nums ${large ? 'text-amber-700 font-medium' : 'text-gray-500'} ${
          floatingHint ? 'absolute right-0 top-full mt-0.5 whitespace-nowrap pointer-events-none' : 'mt-1'}`}>
          {hint}
        </p>
      )}
    </div>
  );
}
