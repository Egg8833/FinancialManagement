"use client";
import { useRef, useState } from 'react';
import { Plus, Check } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import type { PledgeItem } from '../../types';
import { PlatformDatalist, PLATFORM_DATALIST_ID } from '../stocks/PlatformDatalist';
import { pledgeCallPrices, unquotedCollateral } from '../../lib/pledgeCalc';
import { getMarket, maxCollateralUnits } from '../../lib/stockUtils';
import { hasErrors, validatePledge } from '../../lib/formValidation';
import { useToast } from '../../context/ToastContext';
import { AmountInput } from '../ui/AmountInput';
import { Field, focusFirstError, inputClass, primaryButton, secondaryButton } from '../ui/Field';
import { SectionHeader } from './SectionHeader';
import { PledgeRow } from './PledgeRow';
import { QuotaBar } from './QuotaBar';
import { PledgeRatioCard } from './PledgeRatioCard';
import { PortfolioDropSimulator } from './PortfolioDropSimulator';

export function BorrowSection({ pledgePlatforms, borrowByPlatform, collateralByPlatform, borrowingLimits, setBorrowingLimits, onAdd, onUpdate, onDelete }: {
  pledgePlatforms: string[];
  borrowByPlatform: Record<string, PledgeItem[]>;
  collateralByPlatform: Record<string, number>;
  borrowingLimits: Record<string, number>;
  setBorrowingLimits: (v: Record<string, number> | ((p: Record<string, number>) => Record<string, number>)) => void;
  onAdd: (item: Omit<PledgeItem, 'id'>) => void;
  onUpdate: (id: string, data: Partial<PledgeItem>) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const { stockItems, stockQuotes } = useStockContext();
  const { usdToTwd } = useSettingsContext();
  const [isAdding, setIsAdding] = useState(false);

  // 有台股持股（至少 1 張）的平台：質押借款的平台必須與這些名稱一致，才算得出維持率
  const stockPlatforms = Array.from(new Set(
    stockItems
      .filter(i => getMarket(i.symbol) === '台股' && maxCollateralUnits(i.shares, '台股') >= 1)
      .map(i => i.platform?.trim())
      .filter((p): p is string => !!p),
  ));
  const suggestedProtocol =
    stockPlatforms.length === 1 ? stockPlatforms[0]
    : pledgePlatforms.length === 1 ? pledgePlatforms[0]
    : '';
  const openAddForm = () => {
    if (!isAdding && !protocol) setProtocol(suggestedProtocol);
    setIsAdding(!isAdding);
  };
  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState('');
  const [amount, setAmount] = useState('');
  const [value, setValue] = useState('');
  const [apy, setApy] = useState('');
  const [borrowDate, setBorrowDate] = useState('');
  const [repayDate, setRepayDate] = useState('');

  const [showErrors, setShowErrors] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const errors = validatePledge({ name, value, apy, borrowDate, repayDate });
  const shown = showErrors ? errors : {};

  const handleAdd = () => {
    if (hasErrors(errors)) {
      setShowErrors(true);
      focusFirstError(formRef.current);
      return;
    }
    // 「數量」僅加密貨幣質押需要；未填時以借款金額代入，維持與既有資料相同的格式
    onAdd({ name: name.trim(), protocol: protocol.trim() || '未分類', amount: Number(amount) || Number(value) || 0, value: Number(value) || 0, apy: Number(apy) || 0, borrowDate, repayDate });
    setName(''); setProtocol(''); setAmount(''); setValue(''); setApy(''); setBorrowDate(''); setRepayDate('');
    setShowErrors(false);
    toast(`已新增質押借款「${name.trim()}」`);
    setIsAdding(false);
  };

  return (
    <div>
      <PlatformDatalist />
      <SectionHeader title="質押借款" color="bg-indigo-500">
        <button onClick={openAddForm} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-lg text-xs font-medium hover:bg-indigo-100 transition-colors">
          <Plus className="w-3.5 h-3.5" /> 新增質押
        </button>
      </SectionHeader>

      {isAdding && (
        <div ref={formRef} className="mb-6 rounded-2xl border bg-indigo-50/50 border-indigo-100 p-4 sm:p-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Field label="名稱" error={shown.name} className="col-span-2 lg:col-span-1"><input autoFocus type="text" value={name} onChange={e => setName(e.target.value)} placeholder="例：股票質押" className={inputClass(shown.name)} /></Field>
            <Field label="平台（券商）"><input type="text" list={PLATFORM_DATALIST_ID} value={protocol} onChange={e => setProtocol(e.target.value)} placeholder="例：元大" className={inputClass()} /></Field>
            <Field label="借款金額" error={shown.value}><AmountInput scale="large" label="借款金額" value={value} onChange={setValue} className={inputClass(shown.value)} /></Field>
            <Field label="借款年利率 (%)" error={shown.apy}><input type="number" step="0.01" value={apy} onChange={e => setApy(e.target.value)} placeholder="例：2.5" className={inputClass(shown.apy)} /></Field>
            <Field label="借款日"><input type="date" value={borrowDate} onChange={e => setBorrowDate(e.target.value)} className={inputClass()} /></Field>
            <Field label="最後償還日" error={shown.repayDate}><input type="date" value={repayDate} onChange={e => setRepayDate(e.target.value)} className={inputClass(shown.repayDate)} /></Field>
            <Field label="數量（加密貨幣才填）"><input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="選填" className={inputClass()} /></Field>
          </div>
          {protocol.trim() && stockPlatforms.length > 0 && !stockPlatforms.includes(protocol.trim()) && (
            <p className="mt-3 text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
              股票頁沒有平台為「{protocol.trim()}」的台股持股，這筆借款會算不出維持率。
              你的持股平台：
              {stockPlatforms.map(p => (
                <button key={p} type="button" onClick={() => setProtocol(p)} className="ml-1 px-1.5 py-0.5 rounded bg-white border border-amber-200 font-semibold hover:bg-amber-100">{p}</button>
              ))}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button onClick={handleAdd} className={primaryButton}><Check className="w-4 h-4" /> 確認新增</button>
            <button onClick={() => setIsAdding(false)} className={secondaryButton}>取消</button>
          </div>
        </div>
      )}

      {pledgePlatforms.length === 0 && !isAdding && (
        <div className="py-8 text-center text-gray-400 text-sm bg-white rounded-2xl border border-dashed border-gray-200">尚無質押借款項目</div>
      )}

      {pledgePlatforms.map(platform => {
        const items = borrowByPlatform[platform];
        const platformBorrow = items.reduce((s, i) => s + i.value, 0);
        const platformCollateral = collateralByPlatform[platform] || 0;
        const platformLimit = borrowingLimits[platform] || 0;
        return (
          <div key={platform} className="mb-8">
            <div className="flex items-center gap-3 mb-3">
              <span className="text-sm font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full">{platform}</span>
              <div className="flex-1 h-px bg-gray-100" />
            </div>
            <QuotaBar
              limit={platformLimit}
              setLimit={v => setBorrowingLimits(prev => ({ ...prev, [platform]: v }))}
              totalBorrow={platformBorrow}
            />
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden mt-3">
              {items.map(item => (
                <PledgeRow key={item.id} item={item} onUpdate={data => onUpdate(item.id, data)} onDelete={() => onDelete(item.id, item.name)} />
              ))}
            </div>
            <PledgeRatioCard platformName={platform} totalBorrowValue={platformBorrow} totalCollateralValueTWD={platformCollateral}
              callPrices={pledgeCallPrices(platform, platformBorrow, stockItems, stockQuotes, usdToTwd)}
              unquoted={unquotedCollateral(platform, stockItems, stockQuotes)} />
          </div>
        );
      })}

      {/* 情境模擬放在各平台實際明細之後:先看現況,再試算 */}
      <PortfolioDropSimulator
        accounts={pledgePlatforms.map(platform => ({
          platform,
          borrowValue: (borrowByPlatform[platform] ?? []).reduce((s, i) => s + i.value, 0),
          collateralValue: collateralByPlatform[platform] || 0,
        }))}
      />
    </div>
  );
}
