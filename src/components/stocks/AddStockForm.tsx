"use client";
import { useEffect, useRef, useState } from 'react';
import type { StockItem } from '../../types';
import { lookupSymbolName, useNameLookup } from '../../hooks/useNameLookup';
import { MarketSelector } from './MarketSelector';
import { ShareInput } from './ShareInput';
import { ConfirmDialog } from '../ConfirmDialog';
import { Field, focusFirstError, inputClass, FormActions } from '../ui/Field';
import { hasErrors, validateHolding } from '../../lib/formValidation';
import { type Market, toSymbol } from '../../lib/stockUtils';
import { PLATFORM_DATALIST_ID } from './PlatformDatalist';
import { useStockSearch } from '../../hooks/useStockSearch';
import { hasCjk } from '../../lib/stockNameSearch';
import { isValidSymbol } from '../../lib/symbolValidation';
import { apiTry } from '../../lib/apiClient';

const SYMBOL_PLACEHOLDER: Record<Market, string> = {
  '台股': '代號或名稱，例：2330、台積電',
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
  const cjk = hasCjk(symbolRaw);
  const name = useNameLookup(symbolRaw && !cjk ? symbol : '');
  // 台股可打中文名稱或代號開頭,下拉選一檔;已經是完整代號就不再列
  const hits = useStockSearch(symbolRaw, market === '台股');
  const showHits = hits.length > 0 && !hits.some(h => h.code === symbolRaw.trim().toUpperCase());
  const baseErrors = validateHolding({ symbol, shares, cost });
  const errors = cjk ? { ...baseErrors, symbol: '請從下方清單選一檔，或直接填代號（例如 2330）' } : baseErrors;
  // 不記得總成本:用今天股價 × 數量估一個,之後可再改
  const [estimating, setEstimating] = useState(false);
  const [estimatedAt, setEstimatedAt] = useState<number | null>(null);
  const canEstimate = !cjk && isValidSymbol(symbol) && Number(shares) > 0;
  const estimateCost = async () => {
    setEstimating(true);
    const quotes = await apiTry<Record<string, { price?: number } | undefined>>('/api/quote', { query: { symbols: symbol } });
    setEstimating(false);
    const price = quotes?.[symbol]?.price;
    if (!price) { setEstimatedAt(-1); return; }
    setCost(String(Math.round(price * Number(shares))));
    setEstimatedAt(price);
  };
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
          required
          label="代號"
          error={shown.symbol}
          hint={symbolRaw && !cjk && <span className="text-indigo-600 font-medium">{symbol}{name ? ` · ${name}` : ''}</span>}
        >
          <input autoFocus type="text" placeholder={SYMBOL_PLACEHOLDER[market]} value={symbolRaw} onChange={e => setSymbolRaw(e.target.value)} className={inputClass(shown.symbol)} />
          {showHits && (
            <ul role="listbox" aria-label="符合的股票" className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-sm divide-y divide-gray-50">
              {hits.map(h => (
                <li key={h.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => setSymbolRaw(h.code)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-indigo-50"
                  >
                    <span className="font-mono text-gray-500 w-16 shrink-0">{h.code}</span>
                    <span className="text-gray-900 truncate">{h.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Field>
        <Field required label="數量" error={shown.shares}>
          <ShareInput market={market} shares={shares} onChange={setShares} className={inputClass(shown.shares)} />
        </Field>
        <Field
          required
          label="總成本（全部買入金額）"
          error={shown.cost}
          hint={perShare > 0 && (
            <span className={perShare < 1 ? 'text-amber-700 font-medium' : ''}>
              平均每股 {perShare.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              {perShare < 1 && '・看起來像填成每股價格了？這裡要填全部買入金額（股價 × 股數）'}
            </span>
          )}
        >
          <input type="number" inputMode="decimal" step="any" placeholder="例：600000" value={cost} onChange={e => { setCost(e.target.value); setEstimatedAt(null); }} className={inputClass(shown.cost)} />
          {estimatedAt !== null && estimatedAt > 0 && (
            <span className="mt-1 block text-xs text-amber-700">已用今天股價 {estimatedAt.toLocaleString('en-US')} 估算，報酬率會從 0 開始算；之後找到實際成本可再修改。</span>
          )}
          {estimatedAt === -1 && <span className="mt-1 block text-xs text-rose-600">暫時抓不到股價，請手動填寫。</span>}
          {canEstimate && !cost && (
            <button type="button" onClick={() => { void estimateCost(); }} disabled={estimating} className="mt-1 text-xs font-medium text-indigo-600 hover:underline disabled:opacity-50">
              {estimating ? '查詢股價中…' : '不記得？用今天股價估'}
            </button>
          )}
        </Field>
        <Field label="證券戶（選填）">
          <input type="text" list={PLATFORM_DATALIST_ID} placeholder="例：元大、永豐" value={platform} onChange={e => setPlatform(e.target.value)} className={inputClass()} />
        </Field>
        <Field label="購買日期（選填）">
          <input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} className={inputClass()} />
        </Field>
      </div>
      <FormActions className="mt-4" submitLabel={checking ? '查詢代號中…' : '新增'} onSubmit={() => { void handleAdd(); }} onCancel={onCancel} disabled={checking} />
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
