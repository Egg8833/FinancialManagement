"use client";
import { useState } from 'react';
import { Check, X, PlusCircle, MinusCircle } from 'lucide-react';
import type { StockItem } from '../../types';
import { getMarket } from '../../lib/stockUtils';
import {
  estimateFee, estimateSellTax, splitForSell, realizedProfit, formatQty,
  type SellInput, type BuyInput,
} from '../../lib/stockCalc';
import { localDateStr } from '../../lib/dateUtils';
import { money, signed, tone } from './stockFormat';
import { ShareInput } from './ShareInput';
import { Field, inputClass, primaryButton, secondaryButton } from '../ui/Field';

/** 數字輸入：使用者手動改過就不再被自動估算覆蓋 */
function useAutoNumber(auto: number) {
  const [manual, setManual] = useState<string | null>(null);
  return {
    value: manual ?? String(auto),
    num: manual != null ? Number(manual) || 0 : auto,
    set: (v: string) => setManual(v),
    reset: () => setManual(null),
    isManual: manual != null,
  };
}

export function SellPanel({ item, price, currencySymbol, onConfirm, onCancel }: {
  item: StockItem; price: number; currencySymbol: string;
  onConfirm: (s: SellInput) => void; onCancel: () => void;
}) {
  const market = getMarket(item.symbol);
  const [shares, setShares] = useState(String(item.shares));
  const [sellPrice, setSellPrice] = useState(price ? String(price) : '');
  const [date, setDate] = useState(() => localDateStr());
  const tooMany = Number(shares) > item.shares;
  const s = Math.min(Math.max(0, Math.floor(Number(shares) || 0)), item.shares);
  const p = Number(sellPrice) || 0;
  const fee = useAutoNumber(estimateFee(item.symbol, s, p));
  const tax = useAutoNumber(estimateSellTax(item.symbol, s, p));
  const { soldCost } = splitForSell(item, s);
  const pnl = realizedProfit(soldCost, { shares: s, price: p, fee: fee.num, tax: tax.num });
  const valid = s > 0 && p > 0 && !tooMany;

  return (
    <div className="p-4 sm:p-6 bg-amber-50/60 border-t border-amber-100">
      <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-1.5">
        <MinusCircle className="w-4 h-4 text-amber-600" /> 賣出 {item.symbol}
        <span className="text-xs font-normal text-gray-400">持有 {formatQty(item.shares, market)}</span>
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="col-span-2 md:col-span-1">
          <Field label="賣出數量" error={tooMany && `最多 ${formatQty(item.shares, market)}`}>
            <ShareInput market={market} shares={shares} onChange={setShares} label="賣出數量" className={inputClass(tooMany && 'x')} />
          </Field>
          <span className="flex gap-1.5 mt-1.5">
            {[0.25, 0.5, 1].map(r => (
              <button key={r} type="button" onClick={() => setShares(String(Math.floor(item.shares * r)))} className="text-xs min-h-8 px-2.5 rounded-md bg-white border border-gray-200 text-gray-600 hover:text-indigo-600">
                {r === 1 ? '全部' : `${r * 100}%`}
              </button>
            ))}
          </span>
        </div>
        <label className="text-xs text-gray-500">成交價（{currencySymbol}）
          <input type="number" step="any" value={sellPrice} onChange={e => setSellPrice(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
        <label className="text-xs text-gray-500">手續費{fee.isManual ? '' : '（自動估算）'}
          <input type="number" step="any" value={fee.value} onChange={e => fee.set(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
        <label className="text-xs text-gray-500">證交稅{tax.isManual ? '' : '（自動估算）'}
          <input type="number" step="any" value={tax.value} onChange={e => tax.set(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
        <label className="text-xs text-gray-500">賣出日期
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
        <span className="text-gray-500">分攤成本 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(soldCost)}</b></span>
        <span className="text-gray-500">實收 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(s * p - fee.num - tax.num)}</b></span>
        <span className="text-gray-500">已實現損益 <b className={`tabular-nums ${tone(pnl)}`}>{currencySymbol}{signed(pnl)}</b></span>
        {s < item.shares && s > 0 && (
          <span className="text-xs text-gray-400">賣出後剩 {formatQty(item.shares - s, market)}</span>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button disabled={!valid} onClick={() => onConfirm({ shares: s, price: p, fee: fee.num, tax: tax.num, date })} className={primaryButton}>
          <Check className="w-4 h-4" /> 確認賣出
        </button>
        <button onClick={onCancel} className={secondaryButton}><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}

export function BuyPanel({ item, price, currencySymbol, onConfirm, onCancel }: {
  item: StockItem; price: number; currencySymbol: string;
  onConfirm: (b: BuyInput) => void; onCancel: () => void;
}) {
  const market = getMarket(item.symbol);
  const [qty, setQty] = useState('');
  const [buyPrice, setBuyPrice] = useState(price ? String(price) : '');
  const [date, setDate] = useState(() => localDateStr());
  const s = Math.max(0, Number(qty) || 0);
  const p = Number(buyPrice) || 0;
  const fee = useAutoNumber(estimateFee(item.symbol, s, p));
  const newShares = item.shares + s;
  const newCost = item.avgCost + s * p + fee.num;
  const valid = s > 0 && p > 0;

  return (
    <div className="p-4 sm:p-6 bg-indigo-50/60 border-t border-indigo-100">
      <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-1.5">
        <PlusCircle className="w-4 h-4 text-indigo-600" /> 加碼 {item.symbol}
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Field label="買入數量" className="col-span-2 md:col-span-1">
          <ShareInput market={market} shares={qty} onChange={setQty} label="買入數量" className={inputClass()} />
        </Field>
        <label className="text-xs text-gray-500">成交價（{currencySymbol}）
          <input type="number" step="any" value={buyPrice} onChange={e => setBuyPrice(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
        <label className="text-xs text-gray-500">手續費{fee.isManual ? '' : '（自動估算）'}
          <input type="number" step="any" value={fee.value} onChange={e => fee.set(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
        <label className="text-xs text-gray-500">買入日期
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass(false, 'mt-1')} />
        </label>
      </div>
      {valid && (
        <p className="mt-4 text-sm text-gray-500">
          加碼後 <b className="text-gray-800">{formatQty(newShares, market)}</b>，
          總成本 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(newCost)}</b>，
          均價 <b className="text-gray-800 tabular-nums">{currencySymbol}{money(newCost / newShares, 2)}</b>
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button disabled={!valid} onClick={() => onConfirm({ shares: s, price: p, fee: fee.num, date })} className={primaryButton}>
          <Check className="w-4 h-4" /> 確認加碼
        </button>
        <button onClick={onCancel} className={secondaryButton}><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}
