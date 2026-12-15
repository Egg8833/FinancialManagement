"use client";

import { useState } from 'react';
import { Pencil, Trash2, Plus, GripVertical } from 'lucide-react';
import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { AssetItem } from '../../types';
import { useToast } from '../../context/ToastContext';
import { CURRENCY_LABELS } from '../../lib/fx';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import type { AssetDraft } from './assetForm';
import { AssetItemForm } from './AssetItemForm';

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
  const isForeign = !!item.currency && item.currency !== 'TWD' && typeof item.foreignAmount === 'number';
  const { toast } = useToast();

  if (isEditing) {
    // 每次開啟都重新掛載,以目前資料為準(其他裝置同步或匯入後不會沿用舊值)
    return (
      <AssetItemForm
        label={`編輯「${item.name}」`}
        submitLabel="儲存"
        initial={{
          name: item.name, currency: isForeign ? item.currency! : 'TWD',
          amount: (isForeign ? item.foreignAmount! : item.amount).toString(), apy: item.apy ? String(item.apy) : '',
        }}
        allowZero
        onSubmit={draft => { onUpdate(draft); setIsEditing(false); toast('已更新資產項目'); }}
        onCancel={() => setIsEditing(false)}
      />
    );
  }

  const isAuto = item.id.startsWith('auto-');
  return (
    <div
      // 點整列就能編輯(按鈕、拖曳把手除外);鍵盤操作用右側的鉛筆按鈕
      onClick={e => { if (!isAuto && !(e.target as HTMLElement).closest('button')) setIsEditing(true); }}
      title={isAuto ? undefined : '點一下編輯'}
      className={`group flex justify-between items-center text-sm py-2 px-2 hover:bg-gray-50 rounded-lg -mx-2 transition-colors ${isAuto ? '' : 'cursor-pointer'}`}
    >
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
          <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-600 text-[10px] font-bold rounded" title="由其他頁的資料自動帶入">自動</span>
        )}
      </div>
      <span className="font-medium text-gray-900 mx-4">{mf.num(item.amount)}</span>
      <div className={`flex gap-1 ${isAuto ? 'invisible' : 'reveal-on-hover'}`}>
        <button aria-label="編輯項目" title="編輯項目" onClick={() => setIsEditing(true)} className="p-1 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Pencil className="w-3.5 h-3.5" /></button>
        <button aria-label="刪除項目" title="刪除項目" onClick={onDelete} className="p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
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
  const { toast } = useToast();

  if (!isAdding) {
    return (
      <button 
        onClick={() => setIsAdding(true)}
        className="w-full mt-2 min-h-10 py-2 flex items-center justify-center gap-1 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm"
      >
        <Plus className="w-4 h-4" /> 新增項目
      </button>
    );
  }

  return (
    <AssetItemForm
      label="新增資產項目"
      submitLabel="新增"
      onSubmit={draft => { onAdd(draft); setIsAdding(false); toast(`已新增「${draft.name}」`); }}
      onCancel={() => setIsAdding(false)}
    />
  );
}
