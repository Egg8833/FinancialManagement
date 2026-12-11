"use client";
import { useState } from 'react';
import { Trash2, Check, X } from 'lucide-react';
import type { StockItem } from '../../types';
import { useNameLookup } from '../../hooks/useNameLookup';
import { MarketSelector } from './MarketSelector';
import { type Market, getMarket, toSymbol, sharesToUnit, unitToShares, maxCollateralUnits, normalizeCollateralShares } from '../../lib/stockUtils';
import { PLATFORM_DATALIST_ID } from './PlatformDatalist';
import { ShareInput } from './ShareInput';
import { Field, inputClass, primaryButton, secondaryButton } from '../ui/Field';
import { hasErrors, validateHolding } from '../../lib/formValidation';

const SYMBOL_PLACEHOLDER: Record<Market, string> = {
  '台股': '例：0050, 2330',
  '美股': '例：AAPL, TSLA',
  '其他': '例：BTC-USD',
};

/**
 * 持倉編輯表單。只在進入編輯模式時掛載,欄位每次都從最新的 item 初始化
 * (加碼/部分賣出後再編輯,不會帶到舊的股數與成本)。
 */
export function StockEditForm({ item, onSave, onCancel, onDelete }: {
  item: StockItem;
  onSave: (data: Partial<StockItem>) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [editMarket, setEditMarket] = useState<Market>(getMarket(item.symbol));
  const [editSymbolRaw, setEditSymbolRaw] = useState(
    item.symbol.endsWith('.TW') ? item.symbol.slice(0, -3) : item.symbol
  );
  const [editPlatform, setEditPlatform] = useState(item.platform || '');
  const [editShares, setEditShares] = useState(item.shares.toString());
  const [editAvgCost, setEditAvgCost] = useState(item.avgCost.toString());
  // 欄位以顯示單位輸入（台股為「張」、美股為「股」）；舊版誤以股數初始化，造成儲存時乘上 1000
  const [editCollateralShares, setEditCollateralShares] = useState(
    Math.floor(sharesToUnit(item.collateralShares ?? 0, getMarket(item.symbol)).value).toString()
  );
  const [editNotes, setEditNotes] = useState(item.notes || '');
  const [editPurchaseDate, setEditPurchaseDate] = useState(item.purchaseDate || '');

  const editSymbolFull = toSymbol(editSymbolRaw, editMarket);
  const editNamePreview = useNameLookup(editSymbolRaw ? editSymbolFull : '');

  const errors = validateHolding({ symbol: editSymbolFull, shares: editShares, cost: editAvgCost });

  const handleSave = () => {
    if (hasErrors(errors)) return;
    const totalShares = Number(editShares) || 0;
    const collateral = normalizeCollateralShares(unitToShares(Number(editCollateralShares) || 0, editMarket), totalShares, editMarket);
    onSave({
      symbol: editSymbolFull,
      platform: editPlatform.trim(),
      shares: totalShares,
      avgCost: Number(editAvgCost) || 0,
      collateralShares: collateral,
      notes: editNotes.trim(),
      purchaseDate: editPurchaseDate || undefined,
    });
  };

  return (
    <div className="p-4 sm:p-6 bg-gray-50">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-sm font-bold text-gray-700">編輯標的</h4>
        <button onClick={onDelete} className="p-1.5 text-rose-600 hover:bg-rose-100 rounded transition-colors" title="直接移除（不計稅費，移至歷史持有）">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
      <div className="mb-4">
        <label className="block text-xs text-gray-500 mb-1.5">市場</label>
        <MarketSelector value={editMarket} onChange={setEditMarket} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div>
          <label className="block text-xs text-gray-500 mb-1">代號</label>
          <input
            type="text"
            aria-label="代號"
            placeholder={SYMBOL_PLACEHOLDER[editMarket]}
            value={editSymbolRaw}
            onChange={e => setEditSymbolRaw(e.target.value)}
            className={inputClass()}
          />
          {errors.symbol && <p role="alert" className="mt-1 text-xs text-rose-600">{errors.symbol}</p>}
          {editSymbolRaw && !errors.symbol && (
            <p className="text-xs mt-1 text-indigo-600 font-medium">
              {editSymbolFull}{editNamePreview ? ` · ${editNamePreview}` : ''}
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">證券戶</label>
          <input type="text" list={PLATFORM_DATALIST_ID} placeholder="例：元大、永豐" value={editPlatform} onChange={e => setEditPlatform(e.target.value)} className={inputClass()} />
        </div>
        <Field label="數量" error={errors.shares}>
          <ShareInput market={editMarket} shares={editShares} onChange={setEditShares} className={inputClass(errors.shares)} />
        </Field>
        <Field
          label="總成本（全部買入金額）"
          error={errors.cost}
          hint={Number(editShares) > 0 && Number(editAvgCost) > 0 && `平均每股 ${(Number(editAvgCost) / Number(editShares)).toLocaleString('en-US', { maximumFractionDigits: 2 })}`}
        >
          <input type="number" step="any" value={editAvgCost} onChange={e => setEditAvgCost(e.target.value)} className={inputClass(errors.cost)} />
        </Field>
        <div>
          <label className="block text-xs text-gray-500 mb-1">購買日期</label>
          <input type="date" value={editPurchaseDate} onChange={e => setEditPurchaseDate(e.target.value)} className={inputClass()} />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <div>
          <label className="block text-xs text-gray-500 mb-1">備註</label>
          <input type="text" placeholder="例：長期持有, 定期定額" value={editNotes} onChange={e => setEditNotes(e.target.value)} className={inputClass()} />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">
            擔保品（{editMarket === '台股' ? '整張計，0 表示無' : '股，0 表示無'}）
          </label>
          <input
            type="number"
            min="0"
            step="1"
            max={maxCollateralUnits(Number(editShares) || 0, editMarket)}
            placeholder="0"
            value={editCollateralShares}
            onChange={e => {
              const max = maxCollateralUnits(Number(editShares) || 0, editMarket);
              const val = Math.max(0, Math.min(Math.floor(Number(e.target.value) || 0), max));
              setEditCollateralShares(val.toString());
            }}
            className={inputClass()}
          />
          {editMarket === '台股' && (
            <p className="text-xs text-gray-500 mt-1">
              台股質押只能整張（1 張 = 1,000 股），目前持股最多可設 {maxCollateralUnits(Number(editShares) || 0, editMarket)} 張
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button onClick={handleSave} className={primaryButton}><Check className="w-4 h-4" /> 儲存</button>
        <button onClick={onCancel} className={secondaryButton}><X className="w-4 h-4" /> 取消</button>
      </div>
    </div>
  );
}
