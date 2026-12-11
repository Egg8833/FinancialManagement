"use client";
import { useEffect, useRef, useState } from 'react';
import type { StockItem } from '../../types';
import { lookupSymbolName, useNameLookup } from '../../hooks/useNameLookup';
import { MarketSelector } from './MarketSelector';
import { ShareInput } from './ShareInput';
import { ConfirmDialog } from '../ConfirmDialog';
import { Field, focusFirstError, inputClass, primaryButton, secondaryButton } from '../ui/Field';
import { hasErrors, validateHolding } from '../../lib/formValidation';
import { type Market, toSymbol } from '../../lib/stockUtils';
import { PLATFORM_DATALIST_ID } from './PlatformDatalist';

const SYMBOL_PLACEHOLDER: Record<Market, string> = {
  '台股': '例：0050、2330',
  '美股': '例：AAPL、TSLA',
  '其他': '例：BTC-USD',
};

/**
 * 新增持股表單。輸入狀態留在表單內,打字時不會讓整頁持股列重新渲染;
 * 只在開啟時掛載,每次打開都是空白表單。
 */
export function AddStockForm({ onAdd, onCancel }: {
  onAdd: (item: StockItem, name: string) => void;
  onCancel: () => void;
}) {
  const [market, setMarket] = useState<Market>('台股');
  const [symbolRaw, setSymbolRaw] = useState('');
  const [platform, setPlatform] = useState('');
  // 一律以股數保存;台股可用「張」輸入(見 ShareInput)
  const [shares, setShares] = useState('');
  const [cost, setCost] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [checking, setChecking] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  // 打開時捲到看得見的位置,避免按了「新增」卻像沒反應
  useEffect(() => { formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);

  const symbol = toSymbol(symbolRaw, market);
  const name = useNameLookup(symbolRaw ? symbol : '');
  const errors = validateHolding({ symbol, shares, cost });
  const shown = showErrors ? errors : {};
  const perShare = Number(shares) > 0 && Number(cost) > 0 ? Number(cost) / Number(shares) : 0;

  const add = (label: string) => onAdd({
    id: Date.now().toString(),
    symbol,
    platform: platform.trim(),
    shares: Number(shares),
    avgCost: Number(cost) || 0,
    purchaseDate: purchaseDate || undefined,
  }, label);

  const handleAdd = async () => {
    if (checking) return;
    if (hasErrors(errors)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }
    if (name) { add(name); return; }
    // 查不到名稱多半是代號打錯,先問一次;查詢本身失敗(離線等)則照常加入
    setChecking(true);
    const found = await lookupSymbolName(symbol);
    setChecking(false);
    if (found === '') setNotFound(true);
    else add(found ?? symbol);
  };

  return (
    <div ref={formRef} className="mb-6 p-4 sm:p-5 rounded-2xl bg-indigo-50/60 border border-indigo-100 scroll-mt-20">
      <h2 className="text-sm font-bold text-indigo-800 mb-3">新增股票或加密貨幣</h2>
      <div className="mb-4">
        <span className="block text-xs text-gray-500 mb-1.5">市場</span>
        <MarketSelector value={market} onChange={setMarket} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Field
          label="代號"
          error={shown.symbol}
          hint={symbolRaw && <span className="text-indigo-600 font-medium">{symbol}{name ? ` · ${name}` : ''}</span>}
        >
          <input autoFocus type="text" placeholder={SYMBOL_PLACEHOLDER[market]} value={symbolRaw} onChange={e => setSymbolRaw(e.target.value)} className={inputClass(shown.symbol)} />
        </Field>
        <Field label="數量" error={shown.shares}>
          <ShareInput market={market} shares={shares} onChange={setShares} className={inputClass(shown.shares)} />
        </Field>
        <Field
          label="總成本（全部買入金額）"
          error={shown.cost}
          hint={perShare > 0 && (
            <span className={perShare < 1 ? 'text-amber-700 font-medium' : ''}>
              平均每股 {perShare.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              {perShare < 1 && '・看起來像填成每股價格了？這裡要填全部買入金額（股價 × 股數）'}
            </span>
          )}
        >
          <input type="number" step="any" placeholder="例：600000" value={cost} onChange={e => setCost(e.target.value)} className={inputClass(shown.cost)} />
        </Field>
        <Field label="證券戶（選填）">
          <input type="text" list={PLATFORM_DATALIST_ID} placeholder="例：元大、永豐" value={platform} onChange={e => setPlatform(e.target.value)} className={inputClass()} />
        </Field>
        <Field label="購買日期（選填）">
          <input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} className={inputClass()} />
        </Field>
      </div>
      <div className="mt-4 flex gap-2">
        <button onClick={() => { void handleAdd(); }} disabled={checking} className={primaryButton}>{checking ? '查詢代號中…' : '確認新增'}</button>
        <button onClick={onCancel} className={secondaryButton}>取消</button>
      </div>
      {notFound && (
        <ConfirmDialog
          message={`找不到「${symbol}」的報價，可能是代號或市場選錯了。仍要加入的話，市值會先顯示為「—」。`}
          confirmLabel="仍要加入"
          cancelLabel="回去修改"
          onConfirm={() => { setNotFound(false); add(symbol); }}
          onCancel={() => setNotFound(false)}
        />
      )}
    </div>
  );
}
