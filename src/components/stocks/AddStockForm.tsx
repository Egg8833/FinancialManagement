"use client";
import { useState } from 'react';
import type { StockItem } from '../../types';
import { useNameLookup } from '../../hooks/useNameLookup';
import { MarketSelector } from './MarketSelector';
import { type Market, toSymbol, LOT_SIZE } from '../../lib/stockUtils';
import { PLATFORM_DATALIST_ID } from './PlatformDatalist';

const SYMBOL_PLACEHOLDER: Record<Market, string> = {
  '台股': '如: 0050, 2330',
  '美股': '如: AAPL, TSLA',
  '其他': '如: BTC-USD',
};

/**
 * 新增持股表單。輸入狀態留在表單內,打字時不會讓整頁持股列重新渲染;
 * 只在開啟時掛載,每次打開都是空白表單。
 */
export function AddStockForm({ onAdd, onCancel }: {
  onAdd: (item: StockItem) => void;
  onCancel: () => void;
}) {
  const [newMarket, setNewMarket] = useState<Market>('台股');
  const [newSymbolRaw, setNewSymbolRaw] = useState('');
  const [newPlatform, setNewPlatform] = useState('');
  const [newShares, setNewShares] = useState('');
  // 台股預設以「張」輸入（零股可切換為「股」）；儲存時一律換算成股數
  const [newShareUnit, setNewShareUnit] = useState<'張' | '股'>('張');
  const newUnitIsLot = newMarket === '台股' && newShareUnit === '張';
  const newSharesCount = Math.round((Number(newShares) || 0) * (newUnitIsLot ? LOT_SIZE : 1));
  const [newAvgCost, setNewAvgCost] = useState('');
  const [newPurchaseDate, setNewPurchaseDate] = useState('');

  const newSymbolFull = toSymbol(newSymbolRaw, newMarket);
  const newNamePreview = useNameLookup(newSymbolRaw ? newSymbolFull : '');

  const handleAdd = () => {
    if (!newSymbolRaw.trim() || !newShares || !newAvgCost) return;
    onAdd({
      id: Date.now().toString(),
      symbol: newSymbolFull,
      platform: newPlatform.trim(),
      shares: newSharesCount,
      avgCost: Number(newAvgCost) || 0,
      purchaseDate: newPurchaseDate || undefined,
    });
  };

  return (
    <div className="p-6 bg-indigo-50/50 border-b border-gray-100">
      <h4 className="text-sm font-bold text-indigo-800 mb-3">新增標的</h4>
      <div className="mb-4">
        <label className="block text-xs text-gray-500 mb-1.5">市場</label>
        <MarketSelector value={newMarket} onChange={setNewMarket} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div>
          <label className="block text-xs text-gray-500 mb-1">代號</label>
          <input
            type="text"
            placeholder={SYMBOL_PLACEHOLDER[newMarket]}
            value={newSymbolRaw}
            onChange={e => setNewSymbolRaw(e.target.value)}
            className="w-full border rounded p-2 text-sm"
          />
          {newSymbolRaw && (
            <p className="text-[10px] mt-1 text-indigo-500 font-medium">
              {newSymbolFull}{newNamePreview ? ` · ${newNamePreview}` : ''}
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">平台</label>
          <input type="text" list={PLATFORM_DATALIST_ID} placeholder="如: 元大、永豐、複委託（可點選帶入）" value={newPlatform} onChange={e => setNewPlatform(e.target.value)} className="w-full border rounded p-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">
            {newMarket === '台股' ? `持有數量（${newShareUnit}）` : '股數'}
          </label>
          <div className="relative">
            <input
              type="number"
              min="0"
              step={newUnitIsLot ? 1 : 'any'}
              placeholder={newUnitIsLot ? '如: 2' : '如: 2000'}
              value={newShares}
              onChange={e => setNewShares(e.target.value)}
              className={`w-full border rounded p-2 text-sm ${newMarket === '台股' ? 'pr-10' : ''}`}
            />
            {newMarket === '台股' && (
              <button
                type="button"
                onClick={() => setNewShareUnit(u => (u === '張' ? '股' : '張'))}
                title={newShareUnit === '張' ? '切換為「股」（零股）' : '切換為「張」'}
                className="absolute right-1 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-semibold rounded bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
              >
                {newShareUnit}
              </button>
            )}
          </div>
          {newMarket === '台股' && newSharesCount > 0 && (
            <p className="text-[10px] mt-1 text-gray-400 tabular-nums">
              = {newSharesCount.toLocaleString()} 股{newUnitIsLot ? '' : `（${(newSharesCount / LOT_SIZE).toLocaleString()} 張）`}
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">總成本（全部買入金額）</label>
          <input type="number" placeholder="如: 600000" value={newAvgCost} onChange={e => setNewAvgCost(e.target.value)} className="w-full border rounded p-2 text-sm" />
          {newSharesCount > 0 && Number(newAvgCost) > 0 && (
            <p className={`text-[10px] mt-1 tabular-nums ${Number(newAvgCost) / newSharesCount < 1 ? 'text-amber-600 font-medium' : 'text-gray-400'}`}>
              平均每股 {(Number(newAvgCost) / newSharesCount).toLocaleString(undefined, { maximumFractionDigits: 2 })}
              {Number(newAvgCost) / newSharesCount < 1 && '・看起來像填成每股價格了？這裡要填全部買入金額（股價 × 股數）'}
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">購買日期</label>
          <input type="date" value={newPurchaseDate} onChange={e => setNewPurchaseDate(e.target.value)} className="w-full border rounded p-2 text-sm" />
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button onClick={handleAdd} className="px-4 py-2 bg-indigo-600 text-white rounded text-sm hover:bg-indigo-700">確認新增</button>
        <button onClick={onCancel} className="px-4 py-2 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300">取消</button>
      </div>
    </div>
  );
}
