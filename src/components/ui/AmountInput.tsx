"use client";

import { useState } from 'react';
import { useStickyState } from '../../hooks/useStickyState';
import {
  amountHint, isUnusuallyLarge, plainAmount, sanitizeAmountText, suspectYuanInWan, unitTextToYuan, yuanToUnitText,
  type AmountUnit,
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
 * 在「萬」填了像是以元計的數字(例如 50000 → 5 億)時，提示並可一鍵改成元。
 */
export function AmountInput({
  value, onChange, scale = 'daily', label = '金額', className = '', placeholder, autoFocus, onEnter, onEscape, floatingHint,
}: AmountInputProps) {
  const [unit, setUnit] = useStickyState<AmountUnit>(SCALE[scale].unit, SCALE[scale].key);
  const [text, setText] = useState(() => yuanToUnitText(value, unit));
  // 使用者自己打過數字後,切換單位代表「單位選錯了」:數字不動、金額跟著變;
  // 還沒動過的既有金額(編輯時)切換單位只是換個方式顯示,金額不變
  const [typed, setTyped] = useState(false);

  const handleText = (raw: string) => {
    const next = sanitizeAmountText(raw);
    setText(next);
    setTyped(true);
    onChange(unitTextToYuan(next, unit));
  };

  const switchUnit = (next: AmountUnit) => {
    if (next === unit) return;
    setUnit(next);
    if (typed) onChange(unitTextToYuan(text, next));
    else setText(yuanToUnitText(value, next));
  };

  // 「是不是要填元?」:數字不動,只把單位改成元
  const fixToYuan = () => {
    setUnit('元');
    setTyped(true);
    onChange(unitTextToYuan(text, '元'));
  };

  const suspect = suspectYuanInWan(text, unit);
  const large = !suspect && scale === 'daily' && isUnusuallyLarge(value);
  const hint = large ? `金額很大，確定是 ${amountHint(value, '元').slice(2)}元嗎？` : amountHint(value, unit);
  const warn = large || suspect !== null;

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
      {suspect !== null ? (
        <p role="alert" className={`text-xs text-right text-amber-700 font-medium ${
          floatingHint ? 'absolute right-0 top-full mt-0.5 whitespace-nowrap z-10' : 'mt-1'}`}>
          目前單位是「萬」＝ {plainAmount(Number(value))}元。是不是要填 {suspect.toLocaleString('en-US')} 元？
          <button type="button" onClick={fixToYuan} className="ml-1 underline underline-offset-2 font-semibold hover:text-amber-900">
            改成元
          </button>
        </p>
      ) : hint && (
        <p className={`text-right tabular-nums ${warn ? 'text-xs text-amber-700 font-medium' : unit === '萬' ? 'text-sm font-semibold text-indigo-700' : 'text-xs text-gray-500'} ${
          floatingHint ? 'absolute right-0 top-full mt-0.5 whitespace-nowrap pointer-events-none' : 'mt-1'}`}>
          {hint}
        </p>
      )}
    </div>
  );
}
