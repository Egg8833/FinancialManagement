"use client";
import { useState } from 'react';
import { useStockContext } from '../../context/StockContext';
import Link from 'next/link';
import { useToast } from '../../context/ToastContext';
import { getMarket, maxCollateralUnits, normalizeCollateralShares, LOT_SIZE } from '../../lib/stockUtils';
import type { StockItem } from '../../types';

/**
 * 尚未設定擔保品時的快速設定：直接選一檔台股與張數，自動把該股票的「平台」填成這個質押平台並設定擔保股數，
 * 不必再到股票頁手動輸入平台名稱。台股質押只能整張（1,000 股）。
 */
export function CollateralQuickSetup({ platformName }: { platformName: string }) {
  const { stockItems, setStockItems } = useStockContext();
  const { toast } = useToast();
  const platformOf = (i: StockItem) => i.platform?.trim() || '未分類';

  const alreadySet = stockItems.some(i =>
    platformOf(i) === platformName && normalizeCollateralShares(i.collateralShares ?? 0, i.shares, getMarket(i.symbol)) > 0);

  // 可質押：台股且持有至少 1 張；同平台的排前面
  const candidates = stockItems
    .filter(i => getMarket(i.symbol) === '台股' && maxCollateralUnits(i.shares, '台股') >= 1)
    .sort((a, b) => Number(platformOf(b) === platformName) - Number(platformOf(a) === platformName));

  const [selectedId, setSelectedId] = useState(candidates[0]?.id ?? '');
  const selected = candidates.find(c => c.id === selectedId) ?? candidates[0];
  const maxLots = selected ? maxCollateralUnits(selected.shares, '台股') : 0;
  const [lotsInput, setLotsInput] = useState('');
  const lots = Math.max(1, Math.min(maxLots, Math.floor(Number(lotsInput) || maxLots)));

  if (alreadySet) {
    return (
      <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
        「{platformName}」的擔保品已設定，正在等待股價載入後計算維持率…
      </p>
    );
  }

  if (!selected) {
    return (
      <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
        尚未有可設定為擔保品的持股。台股質押需以整張（1 張 = 1,000 股）為單位，請先到
        <Link href="/stocks" className="mx-1 font-semibold underline underline-offset-2">股票頁</Link>
        新增至少 1 張的台股持股。
      </p>
    );
  }

  const apply = () => {
    setStockItems(prev => prev.map(i =>
      i.id === selected.id ? { ...i, platform: platformName, collateralShares: lots * LOT_SIZE } : i));
    toast(`已將 ${selected.symbol.replace(/\.TWO?$/, '')} ${lots} 張設為「${platformName}」擔保品`);
  };

  const moving = platformOf(selected) !== platformName;

  return (
    <div className="bg-amber-50 rounded-xl px-3 py-3">
      <p className="text-xs text-amber-800 font-medium mb-2">
        尚未設定「{platformName}」的擔保品股票。選擇用來質押的持股，系統會自動把平台設為「{platformName}」：
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selected.id}
          onChange={e => { setSelectedId(e.target.value); setLotsInput(''); }}
          className="border border-amber-200 bg-white rounded-lg px-2 py-1.5 text-sm"
          aria-label="擔保品股票"
        >
          {candidates.map(c => (
            <option key={c.id} value={c.id}>
              {c.symbol.replace(/\.TWO?$/, '')}（持有 {maxCollateralUnits(c.shares, '台股')} 張{platformOf(c) !== '未分類' ? `・${platformOf(c)}` : ''}）
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={1}
            max={maxLots}
            step={1}
            value={lotsInput === '' ? maxLots : lotsInput}
            onChange={e => setLotsInput(e.target.value)}
            className="w-16 border border-amber-200 bg-white rounded-lg px-2 py-1.5 text-sm text-right"
            aria-label="擔保張數"
          />
          <span className="text-xs text-amber-800">張</span>
        </div>
        <button
          onClick={apply}
          className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700"
        >
          設為「{platformName}」擔保品
        </button>
      </div>
      <p className="text-[10px] text-amber-700/80 mt-2">
        台股質押只能整張（1 張 = 1,000 股），最多 {maxLots} 張。
        {moving && `此股票的平台會由「${platformOf(selected)}」改為「${platformName}」。`}
      </p>
    </div>
  );
}
