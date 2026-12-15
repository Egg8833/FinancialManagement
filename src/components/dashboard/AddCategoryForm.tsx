"use client";

import { useState } from 'react';
import { Field, inputClass, FormActions } from '../ui/Field';

/** 新增自訂資產類別的表單;送出時名稱已去空白,說明未填則為「自訂資產類別」 */
export function AddCategoryForm({ onAdd, onClose }: {
  onAdd: (title: string, description: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const [tried, setTried] = useState(false);
  const error = tried && !name.trim() && '請輸入類別名稱';

  const submit = () => {
    if (!name.trim()) { setTried(true); return; }
    onAdd(name.trim(), desc.trim() || '自訂資產類別');
    onClose();
  };

  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-3" onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field required label="類別名稱" error={error}>
          <input
            type="text" value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
            placeholder="例：保險、退休金" className={inputClass(error)} autoFocus
          />
        </Field>
        <Field label="說明（選填）">
          <input
            type="text" value={desc} onChange={e => setDesc(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
            placeholder="簡短描述這個類別" className={inputClass()}
          />
        </Field>
      </div>
      <FormActions submitLabel="新增" onSubmit={submit} onCancel={onClose} />
    </div>
  );
}
