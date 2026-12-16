"use client";

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { DividendRecord } from '../../../types';
import { localDateStr } from '../../../lib/dateUtils';

/** 手動新增一筆股利(現金或配股) */
export function AddDividendRow({
  symbol, currentShares, currency, onConfirm, onCancel,
}: {
  symbol: string; currentShares: number; currency: 'TWD' | 'USD';
  onConfirm: (record: Omit<DividendRecord, 'id' | 'source'>) => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(() => localDateStr());
  const [dps, setDps] = useState('');
  const [shares, setShares] = useState(String(currentShares));
  const [type, setType] = useState<'cash' | 'stock'>('cash');

  return (
    <div className="flex flex-wrap items-center gap-2 p-3 bg-indigo-50 rounded-lg text-sm">
      <input type="date" value={date} onChange={e => setDate(e.target.value)} className="border border-indigo-200 rounded px-2 py-1 text-xs bg-white" />
      <select value={type} onChange={e => setType(e.target.value as 'cash' | 'stock')} className="border border-indigo-200 rounded px-2 py-1 text-xs bg-white">
        <option value="cash">現金股利</option>
        <option value="stock">股票股利</option>
      </select>
      <input type="number" inputMode="decimal" placeholder={type === 'stock' ? '每股配股' : '每股股利'} value={dps} onChange={e => setDps(e.target.value)} className="w-24 border border-indigo-200 rounded px-2 py-1 text-xs text-right bg-white" />
      <input type="number" inputMode="decimal" placeholder="股數" value={shares} onChange={e => setShares(e.target.value)} className="w-24 border border-indigo-200 rounded px-2 py-1 text-xs text-right bg-white" />
      <button
        onClick={() => {
          if (!dps || Number(dps) <= 0 || !shares || Number(shares) <= 0) return;
          onConfirm({ symbol, date, dividendPerShare: Number(dps), shares: Number(shares), currency, type });
        }}
        className="text-indigo-600 hover:text-indigo-800"
        aria-label="確認新增"
      >
        <Check className="w-4 h-4" />
      </button>
      <button onClick={onCancel} className="text-gray-400 hover:text-gray-600" aria-label="取消"><X className="w-4 h-4" /></button>
    </div>
  );
}
