"use client";

import { useState } from 'react';
import { useStickyState } from '../../hooks/useStickyState';
import {
  amountHint, sanitizeAmountText, unitTextToYuan, yuanToUnitText, type AmountUnit,
} from '../../lib/amountUnit';

interface AmountInputProps {
  /** 金額（元），字串形式以便表示「尚未輸入」 */
  value: string;
  /** 回傳金額（元）字串；清空時為 '' */
  onChange: (yuan: string) => void;
  className?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onEnter?: () => void;
  onEscape?: () => void;
  /** 換算提示浮在輸入框下方、不佔版面高度；用於與其他控制項 items-center 同列時，避免輸入框被擠歪 */
  floatingHint?: boolean;
}

/**
 * 金額輸入框：預設以「萬」輸入（可打小數，例如 3.2 萬），右側可切換成「元」，
 * 下方即時顯示換算後的完整金額，避免多打或少打一個 0。單位選擇會記住。
 */
export function AmountInput({ value, onChange, className = '', placeholder, autoFocus, onEnter, onEscape, floatingHint }: AmountInputProps) {
  const [unit, setUnit] = useStickyState<AmountUnit>('萬', 'compass-amount-unit');
  const [text, setText] = useState(() => yuanToUnitText(value, unit));

  const handleText = (raw: string) => {
    const next = sanitizeAmountText(raw);
    setText(next);
    onChange(unitTextToYuan(next, unit));
  };

  const toggleUnit = () => {
    const nextUnit: AmountUnit = unit === '萬' ? '元' : '萬';
    setUnit(nextUnit);
    setText(yuanToUnitText(value, nextUnit));
  };

  const hint = amountHint(value, unit);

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
          placeholder={placeholder ?? (unit === '萬' ? '例：3.5' : '例：35000')}
          autoFocus={autoFocus}
          className={`${className} pr-9`}
          aria-label={`金額（單位：${unit}）`}
        />
        <button
          type="button"
          onClick={toggleUnit}
          title={`目前單位：${unit}，點擊切換為${unit === '萬' ? '元' : '萬'}`}
          className="absolute right-1 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-semibold rounded bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
        >
          {unit}
        </button>
      </div>
      {hint && (
        <p className={`text-[10px] text-gray-400 text-right tabular-nums ${floatingHint ? 'absolute right-0 top-full mt-0.5 whitespace-nowrap pointer-events-none' : 'mt-0.5'}`}>
          {hint}
        </p>
      )}
    </div>
  );
}
