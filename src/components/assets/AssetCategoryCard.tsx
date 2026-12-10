"use client";

import { useState } from 'react';
import { Pencil, Trash2, Check, X, ChevronDown, ChevronUp } from 'lucide-react';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor,
  useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext, verticalListSortingStrategy,
  arrayMove, sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import type { AssetCategory } from '../../types';
import { ConfirmDialog } from '../ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { STALE_ASSET_MONTHS } from '../../lib/dateUtils';
import { itemStaleMonths, staleItemsOf } from '../../lib/assetFreshness';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { EditableAssetRow, SortableAssetRow, AddAssetRow } from './AssetRows';
import type { AssetDraft } from './assetForm';

const CARD_COLOR_OPTIONS = [
  { colorClass: 'bg-emerald-400', bgClass: 'bg-emerald-50' },
  { colorClass: 'bg-violet-400',  bgClass: 'bg-violet-50'  },
  { colorClass: 'bg-orange-400',  bgClass: 'bg-orange-50'  },
  { colorClass: 'bg-teal-400',    bgClass: 'bg-teal-50'    },
  { colorClass: 'bg-pink-400',    bgClass: 'bg-pink-50'    },
  { colorClass: 'bg-yellow-400',  bgClass: 'bg-yellow-50'  },
  { colorClass: 'bg-blue-400',    bgClass: 'bg-blue-50'    },
  { colorClass: 'bg-rose-400',    bgClass: 'bg-rose-50'    },
];

interface AssetCategoryCardProps {
  category: AssetCategory;
  onUpdateAsset: (categoryId: string, itemId: string, draft: AssetDraft) => void;
  /** 確認這些項目的金額仍正確(清除過期提醒) */
  onConfirmAssets: (categoryId: string, itemIds: string[]) => void;
  onDeleteAsset: (categoryId: string, itemId: string) => void;
  onAddAsset: (categoryId: string, draft: AssetDraft) => void;
  onReorderAssetItems?: (categoryId: string, orderedIds: string[]) => void;
  onUpdateCategory?: (id: string, title: string, description: string, colorClass: string, bgClass: string) => void;
  onDeleteCategory?: (id: string) => void;
}

export function AssetCategoryCard({ category, onUpdateAsset, onConfirmAssets, onDeleteAsset, onAddAsset, onReorderAssetItems, onUpdateCategory, onDeleteCategory }: AssetCategoryCardProps) {
  const fmt = useMoneyFormat();
  const [isEditingCard, setIsEditingCard] = useState(false);
  const [confirmDeleteCard, setConfirmDeleteCard] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [editTitle, setEditTitle] = useState(category.title);
  const [editDesc, setEditDesc] = useState(category.description);
  const [editColor, setEditColor] = useState({ colorClass: category.colorClass, bgClass: category.bgClass });
  const { toast } = useToast();

  const categoryTotal = category.items.reduce((sum, item) => sum + item.amount, 0);
  // 太久沒更新的手動項目(股票等自動項目不算)
  const staleItems = staleItemsOf(category);
  const confirmItems = (ids: string[]) => {
    onConfirmAssets(category.id, ids);
    toast('已確認金額仍正確');
  };

  // 自動同步項目（如股票市值）只在總覽計算時併入，不是真正存在於此分類的
  // 項目，不能被排序或編輯，故排除在拖曳排序清單之外，維持固定顯示在最後。
  const realItems = category.items.filter(item => !item.id.startsWith('auto-'));
  const autoItems = category.items.filter(item => item.id.startsWith('auto-'));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = realItems.findIndex(i => i.id === active.id);
    const newIndex = realItems.findIndex(i => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(realItems, oldIndex, newIndex);
    onReorderAssetItems?.(category.id, reordered.map(i => i.id));
  };

  const handleSaveCard = () => {
    if (!editTitle.trim()) return;
    onUpdateCategory?.(category.id, editTitle.trim(), editDesc.trim() || '自訂資產類別', editColor.colorClass, editColor.bgClass);
    setIsEditingCard(false);
    toast('已更新資產類別');
  };

  const resetCardForm = () => {
    setEditTitle(category.title);
    setEditDesc(category.description);
    setEditColor({ colorClass: category.colorClass, bgClass: category.bgClass });
  };
  const startEditCard = () => {
    resetCardForm();
    setIsEditingCard(true);
  };
  const handleCancelEdit = () => {
    resetCardForm();
    setIsEditingCard(false);
  };

  const handleDeleteCard = () => {
    onDeleteCategory?.(category.id);
    toast(`已刪除「${category.title}」`, 'info');
  };

  return (
    <div className="group relative bg-white rounded-2xl p-6 shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300 overflow-hidden flex flex-col">
      <div className={`absolute top-0 left-0 right-0 h-1.5 ${isEditingCard ? editColor.colorClass : category.colorClass}`}></div>

      {isEditingCard ? (
        <div className="mb-4 space-y-2">
          <div>
            <label className="block text-xs text-gray-500 mb-1">類別名稱</label>
            <input
              type="text"
              value={editTitle}
              onChange={e => setEditTitle(e.target.value)}
              className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">說明</label>
            <input
              type="text"
              value={editDesc}
              onChange={e => setEditDesc(e.target.value)}
              className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500"
              placeholder="簡短描述此類別"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">顏色</label>
            <div className="flex gap-2 flex-wrap">
              {CARD_COLOR_OPTIONS.map(opt => (
                <button
                  key={opt.colorClass}
                  onClick={() => setEditColor(opt)}
                  className={`w-6 h-6 rounded-full ${opt.colorClass} transition-transform ${editColor.colorClass === opt.colorClass ? 'ring-2 ring-offset-1 ring-gray-400 scale-110' : 'hover:scale-110'}`}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={handleSaveCard} className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700">
              <Check className="w-3.5 h-3.5" /> 儲存
            </button>
            <button onClick={handleCancelEdit} className="flex items-center gap-1 px-3 py-1.5 bg-white text-gray-500 border border-gray-200 rounded-lg text-xs hover:bg-gray-50">
              <X className="w-3.5 h-3.5" /> 取消
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <div className={`inline-block px-3 py-1 rounded-full ${category.bgClass} text-xs font-medium text-gray-700 border border-white/50`}>
                {category.title}
              </div>
              {staleItems.length > 0 && (
                <button
                  onClick={() => confirmItems(staleItems.map(i => i.id))}
                  className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-medium hover:bg-amber-100 transition-colors"
                  title={`${staleItems.map(i => i.name).join('、')}超過 ${STALE_ASSET_MONTHS} 個月沒更新。金額有變就點項目上的鉛筆更新；都沒變的話點這裡一次確認，提醒就會消失。`}
                >
                  {staleItems.length} 項太久沒更新 · 全部仍正確
                </button>
              )}
            </div>
            <h4 className="font-bold text-2xl text-gray-900">{fmt.money(categoryTotal)}</h4>
          </div>
          <div className="flex items-center gap-1 mt-1">
            {(onUpdateCategory || onDeleteCategory) && (
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {onUpdateCategory && (
                  <button aria-label="編輯類別" title="編輯類別" onClick={startEditCard} className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {onDeleteCategory && (
                  <button aria-label="刪除類別" title="刪除類別" onClick={() => setConfirmDeleteCard(true)} className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <button
              onClick={() => setCollapsed(c => !c)}
              className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors ml-1"
              title={collapsed ? '展開' : '折疊'}
              aria-label={collapsed ? '展開類別' : '折疊類別'}
            >
              {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {!isEditingCard && <p className="text-sm text-gray-500 mb-4">{category.description}</p>}

      {!collapsed && (
        <div className="space-y-1 pt-4 border-t border-gray-50 flex-grow">
          {onReorderAssetItems ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={realItems.map(i => i.id)} strategy={verticalListSortingStrategy}>
                {realItems.map(item => (
                  <SortableAssetRow
                    key={item.id}
                    item={item}
                    staleMonths={itemStaleMonths(category, item)}
                    onConfirm={() => confirmItems([item.id])}
                    onUpdate={draft => onUpdateAsset(category.id, item.id, draft)}
                    onDelete={() => onDeleteAsset(category.id, item.id)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          ) : (
            realItems.map(item => (
              <EditableAssetRow
                key={item.id}
                item={item}
                staleMonths={itemStaleMonths(category, item)}
                onConfirm={() => confirmItems([item.id])}
                onUpdate={draft => onUpdateAsset(category.id, item.id, draft)}
                onDelete={() => onDeleteAsset(category.id, item.id)}
              />
            ))
          )}

          {autoItems.map(item => (
            <EditableAssetRow
              key={item.id}
              item={item}
              onUpdate={() => {}}
              onDelete={() => {}}
            />
          ))}

          <AddAssetRow onAdd={draft => onAddAsset(category.id, draft)} />
        </div>
      )}

      {confirmDeleteCard && (
        <ConfirmDialog
          message={`確定要刪除「${category.title}」整個類別及其所有項目嗎？`}
          onConfirm={handleDeleteCard}
          onCancel={() => setConfirmDeleteCard(false)}
        />
      )}
    </div>
  );
}
