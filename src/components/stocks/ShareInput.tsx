"use client";

import { useState } from 'react';
import { LOT_SIZE, type Market } from '../../lib/stockUtils';
import { useStickyState } from '../../hooks/useStickyState';

type ShareUnit = '張' | '股';

/** 股數 → 輸入框文字;'' 表示尚未輸入 */
const toText = (shares: string, unit: ShareUnit) =>
  shares === '' ? '' : String(Number((Number(shares) / (unit === '張' ? LOT_SIZE : 1)).toFixed(3)));

/**
 * 股數輸入框:新增、編輯、加碼、賣出共用。台股可切換「張｜股」並記住上次的選擇,
 * 對外一律是股數,下方顯示換算結果。美股與其他市場只有「股」。
 */
export function ShareInput({ market, shares, onChange, className, label = '數量', note }: {
  market: Market;
  shares: string;
  onChange: (shares: string) => void;
  className: string;
  label?: string;
  /** 接在換算結果後面的補充 */
  note?: string;
}) {
  const [savedUnit, setSavedUnit] = useStickyState<ShareUnit>('張', 'compass-share-unit');
  const unit: ShareUnit = market === '台股' ? savedUnit : '股';
  // 只記住「自己送出去的文字」;外部改動股數(例如賣出按 25%)或切換單位時改用換算結果
  const [typed, setTyped] = useState({ text: '', shares: '', unit });
  const text = typed.shares === shares && typed.unit === unit ? typed.text : toText(shares, unit);

  const handleText = (raw: string) => {
    const n = Number(raw);
    const next = raw.trim() === '' || !Number.isFinite(n) ? '' : String(market === '台股' ? Math.round(n * (unit === '張' ? LOT_SIZE : 1)) : n);
    setTyped({ text: raw, shares: next, unit });
    onChange(next);
  };

  const count = Number(shares);
  return (
    <>
      <div className="relative">
        <input
          type="number" inputMode="decimal"
          min="0"
          step="any"
          placeholder={unit === '張' ? '例：2' : '例：2000'}
          value={text}
          onChange={e => handleText(e.target.value)}
          aria-label={`${label}（${unit}）`}
          className={`${className} ${market === '台股' ? 'pr-17' : ''}`}
        />
        {market === '台股' && (
          <span role="group" aria-label="數量單位" className="absolute right-1 top-1/2 -translate-y-1/2 flex rounded-md bg-gray-100 p-0.5">
            {(['張', '股'] as const).map(u => (
              <button
                key={u}
                type="button"
                onClick={() => setSavedUnit(u)}
                aria-pressed={unit === u}
                className={`w-7 py-1 text-xs font-semibold rounded leading-none ${unit === u ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500'}`}
              >
                {u}
              </button>
            ))}
          </span>
        )}
      </div>
      {market === '台股' && count > 0 && (
        <p className="mt-1 text-xs text-gray-500 tabular-nums">
          = {unit === '張' ? `${count.toLocaleString('en-US')} 股` : `${(count / LOT_SIZE).toLocaleString('en-US', { maximumFractionDigits: 3 })} 張`}{note}
        </p>
      )}
    </>
  );
}
