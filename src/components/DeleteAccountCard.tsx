"use client";

import { useState } from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { signOutAndClear } from '../lib/signOutAndClear';

/** 必須和 src/server/deleteAccount.ts 的 DELETE_ACCOUNT_CONFIRM 相同 */
const DELETE_ACCOUNT_CONFIRM = 'DELETE_MY_ACCOUNT';
const CONFIRM_WORD = '刪除';

/** 永久刪除雲端帳號與所有資料(個資法:當事人請求刪除的權利) */
export function DeleteAccountCard() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [clearLocal, setClearLocal] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/user/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: DELETE_ACCOUNT_CONFIRM }),
      });
      if (!res.ok) throw new Error(String(res.status));
      if (clearLocal) {
        try { localStorage.clear(); } catch { /* 隱私模式等情況無法存取,略過 */ }
      }
      toast('帳號與雲端資料已永久刪除', 'success');
      await signOutAndClear();
    } catch {
      toast('刪除失敗，請稍後再試', 'error');
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-rose-100 shadow-sm p-6">
      <h3 className="font-bold text-rose-700 flex items-center gap-2">
        <Trash2 className="w-4 h-4" />刪除帳號
      </h3>
      <p className="text-sm text-gray-500 mt-2">
        永久刪除您的帳號與所有雲端資料（資產、負債、快照、股票、貸款、現金流、設定等），刪除後無法復原。
        建議先使用上方「匯出備份」保存一份資料。
      </p>

      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="mt-4 px-4 py-2 text-sm font-medium text-rose-600 border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors"
        >
          我要刪除帳號
        </button>
      ) : (
        <div className="mt-4 p-4 bg-rose-50 border border-rose-100 rounded-xl space-y-3">
          <div className="flex items-start gap-2 text-sm text-rose-700">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>此動作無法復原。請輸入「{CONFIRM_WORD}」確認。</span>
          </div>
          <input
            value={typed}
            onChange={e => setTyped(e.target.value)}
            placeholder={CONFIRM_WORD}
            className="w-full px-3 py-2 text-sm border border-rose-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-300 bg-white"
          />
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={clearLocal} onChange={e => setClearLocal(e.target.checked)} />
            同時清除這個瀏覽器裡的本機資料
          </label>
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => { setOpen(false); setTyped(''); }}
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              取消
            </button>
            <button
              onClick={handleDelete}
              disabled={typed.trim() !== CONFIRM_WORD || busy}
              className="px-4 py-2 text-sm font-medium text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {busy ? '刪除中…' : '永久刪除'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
