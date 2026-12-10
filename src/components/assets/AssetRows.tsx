"use client";

import { useState } from 'react';
import { Pencil, Trash2, Check, X, Plus, GripVertical } from 'lucide-react';
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { AssetItem, AssetCurrency } from '../../types';
import { useToast } from '../../context/ToastContext';
import { AmountInput } from '../ui/AmountInput';
import { CURRENCY_LABELS } from '../../lib/fx';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useBuildDraft, CurrencySelect, ApyInput, NO_RATE_MSG, type AssetDraft } from './assetForm';

interface EditableAssetRowProps {
  item: AssetItem;
  /** 幾個月沒更新;未過期時為 null 或省略 */
  staleMonths?: number | null;
  /** 確認金額仍正確 */
  onConfirm?: () => void;
  onUpdate: (draft: AssetDraft) => void;
  onDelete: () => void;
  dragHandle?: { attributes: DraggableAttributes; listeners: DraggableSyntheticListeners };
}

export function EditableAssetRow({ item, staleMonths, onConfirm, onUpdate, onDelete, dragHandle }: EditableAssetRowProps) {
  const mf = useMoneyFormat();
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(item.name);
  const isForeign = !!item.currency && item.currency !== 'TWD' && typeof item.foreignAmount === 'number';
  const [editCurrency, setEditCurrency] = useState<AssetCurrency>(isForeign ? item.currency! : 'TWD');
  const [editAmount, setEditAmount] = useState((isForeign ? item.foreignAmount! : item.amount).toString());
  const [editApy, setEditApy] = useState(item.apy ? String(item.apy) : '');
  const { toast } = useToast();
  const buildDraft = useBuildDraft();

  // 每次開始編輯都以目前資料為準(其他裝置同步或匯入後不會沿用舊值)
  const startEdit = () => {
    setEditName(item.name);
    setEditCurrency(isForeign ? item.currency! : 'TWD');
    setEditAmount((isForeign ? item.foreignAmount! : item.amount).toString());
    setEditApy(item.apy ? String(item.apy) : '');
    setIsEditing(true);
  };

  const handleSave = () => {
    const draft = buildDraft(editName, editCurrency, Number(editAmount) || 0, editApy);
    if (!draft) { toast(NO_RATE_MSG, 'error'); return; }
    onUpdate(draft);
    setIsEditing(false);
    toast('已更新資產項目');
  };

  const handleDelete = () => {
    onDelete();
  };

  if (isEditing) {
    return (
      <div className="flex flex-wrap items-start gap-2 py-2">
        <div className="basis-full">
          <label className="block text-xs text-gray-500 mb-1">名稱</label>
          <input 
            type="text" 
            value={editName} 
            onChange={e => setEditName(e.target.value)} 
            className="w-full text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-indigo-500" 
            placeholder="項目名稱"
          />
        </div>
        <div className="w-[4.5rem] shrink-0">
          <label className="block text-xs text-gray-500 mb-1">幣別</label>
          <CurrencySelect value={editCurrency} onChange={setEditCurrency} />
        </div>
        <div className="flex-1 min-w-[7rem]">
          <label className="block text-xs text-gray-500 mb-1">金額</label>
          <AmountInput
            value={editAmount}
            onChange={setEditAmount}
            onEnter={handleSave}
            className="w-full text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-indigo-500 text-right"
          />
        </div>
        <div className="w-[4.5rem] shrink-0">
          <label className="block text-xs text-gray-500 mb-1">年利率 %</label>
          <ApyInput value={editApy} onChange={setEditApy} onEnter={handleSave} />
        </div>
        <div className="flex gap-1 mt-5">
          <button aria-label="儲存" title="儲存" onClick={handleSave} className="p-1 text-green-600 hover:bg-green-50 rounded"><Check className="w-4 h-4" /></button>
          <button aria-label="取消" title="取消" onClick={() => setIsEditing(false)} className="p-1 text-gray-400 hover:bg-gray-100 rounded"><X className="w-4 h-4" /></button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex justify-between items-center text-sm py-2 px-2 hover:bg-gray-50 rounded-lg -mx-2 transition-colors">
      {dragHandle && (
        <button
          {...dragHandle.attributes}
          {...dragHandle.listeners}
          className="mr-1 p-1 -ml-1 text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing touch-none shrink-0"
          aria-label={`拖曳排序「${item.name}」`}
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 flex-1 min-w-0">
        <span className="text-gray-600">{item.name}</span>
        {isForeign && (
          <span className="text-[11px] text-gray-400 whitespace-nowrap" title={`以 ${CURRENCY_LABELS[item.currency!]} 計價，依每日匯率換算台幣`}>
            {item.currency} {mf.dec(item.foreignAmount!)}
          </span>
        )}
        {!!item.apy && (
          <span className="text-[11px] text-emerald-600 whitespace-nowrap" title="每月利息自動計入收支頁的收入">年利 {item.apy}%</span>
        )}
        {!!staleMonths && onConfirm && (
          <button
            onClick={onConfirm}
            aria-label={`「${item.name}」${staleMonths} 個月沒更新，確認金額仍正確`}
            title="金額有變就點鉛筆更新；沒變的話點這裡確認，提醒就會消失。"
            className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-medium whitespace-nowrap hover:bg-amber-100 transition-colors"
          >
            {staleMonths} 個月沒更新 · 仍正確
          </button>
        )}
        {item.id.startsWith('auto-') && (
          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded uppercase tracking-wider animate-pulse">Live</span>
        )}
      </div>
      <span className="font-medium text-gray-900 mx-4">{mf.dec(item.amount)}</span>
      <div className={`flex gap-1 transition-opacity ${item.id.startsWith('auto-') ? 'invisible' : 'opacity-60 sm:opacity-0 sm:group-hover:opacity-100'}`}>
        <button aria-label="編輯項目" title="編輯項目" onClick={startEdit} className="p-1 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
        <button aria-label="刪除項目" title="刪除項目" onClick={handleDelete} className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}

type SortableAssetRowProps = Omit<EditableAssetRowProps, 'dragHandle'>;

export function SortableAssetRow({ item, ...rest }: SortableAssetRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style} className="relative bg-white">
      <EditableAssetRow item={item} {...rest} dragHandle={{ attributes, listeners }} />
    </div>
  );
}

interface AddAssetRowProps {
  onAdd: (draft: AssetDraft) => void;
}

export function AddAssetRow({ onAdd }: AddAssetRowProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<AssetCurrency>('TWD');
  const [amount, setAmount] = useState('');
  const [apy, setApy] = useState('');
  const { toast } = useToast();
  const buildDraft = useBuildDraft();

  const handleAdd = () => {
    if (!name.trim() || !amount) return;
    const draft = buildDraft(name, currency, Number(amount), apy);
    if (!draft) { toast(NO_RATE_MSG, 'error'); return; }
    onAdd(draft);
    setName('');
    setAmount('');
    setApy('');
    setCurrency('TWD');
    setIsAdding(false);
  };

  if (!isAdding) {
    return (
      <button 
        onClick={() => setIsAdding(true)}
        className="w-full mt-2 py-2 flex items-center justify-center gap-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors border border-dashed border-indigo-200"
      >
        <Plus className="w-3 h-3" /> 新增項目
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-2 py-2 mt-2 bg-indigo-50/50 p-2 rounded-lg -mx-2">
      <div className="basis-full">
        <label className="block text-xs text-gray-500 mb-1">名稱</label>
        <input 
          type="text" 
          value={name} 
          onChange={e => setName(e.target.value)} 
          className="w-full text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-indigo-500" 
          placeholder="項目名稱"
          autoFocus
        />
      </div>
      <div className="w-[4.5rem] shrink-0">
        <label className="block text-xs text-gray-500 mb-1">幣別</label>
        <CurrencySelect value={currency} onChange={setCurrency} />
      </div>
      <div className="flex-1 min-w-[7rem]">
        <label className="block text-xs text-gray-500 mb-1">金額</label>
        <AmountInput
          value={amount}
          onChange={setAmount}
          onEnter={handleAdd}
          className="w-full text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-indigo-500 text-right"
        />
      </div>
      <div className="w-[4.5rem] shrink-0">
        <label className="block text-xs text-gray-500 mb-1">年利率 %</label>
        <ApyInput value={apy} onChange={setApy} onEnter={handleAdd} />
      </div>
      <div className="flex gap-1 mt-5">
        <button aria-label="新增項目" title="新增項目" onClick={handleAdd} className="p-1 text-indigo-600 hover:bg-indigo-100 rounded"><Plus className="w-4 h-4" /></button>
        <button aria-label="取消" title="取消" onClick={() => setIsAdding(false)} className="p-1 text-gray-400 hover:bg-gray-100 rounded"><X className="w-4 h-4" /></button>
      </div>
    </div>
  );
}
