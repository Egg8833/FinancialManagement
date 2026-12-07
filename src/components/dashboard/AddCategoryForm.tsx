"use client";

import { useState } from 'react';
import { Check, X } from 'lucide-react';

/** 新增自訂資產大類的表單;送出時名稱已去空白,說明未填則為「自訂資產類別」 */
export function AddCategoryForm({ onAdd, onClose }: {
  onAdd: (title: string, description: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const submit = () => {
    if (!name.trim()) return;
    onAdd(name.trim(), desc.trim() || '自訂資產類別');
    onClose();
  };

  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-end">
      <div className="flex-1">
        <label className="block text-xs text-gray-500 mb-1">類別名稱 *</label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="例：保險、退休金"
          className="w-full border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
          autoFocus
        />
      </div>
      <div className="flex-1">
        <label className="block text-xs text-gray-500 mb-1">說明（選填）</label>
        <input
          type="text"
          value={desc}
          onChange={e => setDesc(e.target.value)}
          placeholder="簡短描述此類別"
          className="w-full border border-indigo-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 bg-white"
        />
      </div>
      <div className="flex gap-2 shrink-0">
        <button
          onClick={submit}
          className="flex items-center gap-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
        >
          <Check className="w-4 h-4" /> 新增
        </button>
        <button aria-label="取消" title="取消"
          onClick={onClose}
          className="flex items-center gap-1 px-3 py-2 bg-white text-gray-500 border border-gray-200 rounded-lg text-sm hover:bg-gray-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
