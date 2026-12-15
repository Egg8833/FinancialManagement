"use client";

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { Mail, Send, CheckCircle, AlertCircle, Loader2, X } from 'lucide-react';
import { usePortfolioSummary } from '../context/AppContext';
import { useAssetContext } from '../context/AssetContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { localDateStr } from '../lib/dateUtils';
import { useEscape } from '../hooks/useEscape';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { apiFetch, ApiError } from '../lib/apiClient';

/**
 * 手動寄送資產報表對話框(由頂部「資料」選單開啟):僅限登入使用者,收件人固定為登入帳號的 Email,
 * 報表內容由伺服器依雲端資料計算(見 src/server/sendReport.ts)。
 */
export function EmailReportSender({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  const { setLastReportSent } = useSettingsContext();
  const f = useMoneyFormat();
  const { totalAssets, totalLiabilities } = useAssetContext();
  const { syncing, monthlyNetCashFlow, netWorth } = usePortfolioSummary();
  const { toast } = useToast();
  const { data: session, status } = useSession();
  const accountEmail = session?.user?.email ?? '';
  const isLoggedIn = status === 'authenticated';
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleSend = async () => {
    if (!isLoggedIn) {
      setResult({ success: false, message: '請先登入後再寄送報表' });
      return;
    }
    if (syncing) {
      setResult({ success: false, message: '雲端資料載入中，請稍候再試' });
      return;
    }

    setSending(true);
    setResult(null);

    const fail = (msg: string) => {
      setResult({ success: false, message: msg });
      toast(msg, 'error');
    };
    try {
      const data = await apiFetch<{ success?: boolean; message?: string; error?: string }>('/api/user/report', { method: 'POST' });
      if (data?.success) {
        setResult({ success: true, message: data.message || '報表寄送成功！' });
        toast('📧 資產報表已寄出');
        setLastReportSent(localDateStr());
      } else {
        fail(data?.error || '寄送失敗');
      }
    } catch (err) {
      fail(err instanceof ApiError ? err.message : '網路連線失敗');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => onClose()}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3 text-white">
            <Mail className="w-5 h-5" />
            <h3 className="font-bold text-lg">寄送資產報表</h3>
          </div>
          <button aria-label="關閉" title="關閉" onClick={() => onClose()} className="text-white/70 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-gray-500">
            將目前的資產狀況報表以電子郵件寄送。報表內容包含資產、負債、現金流及貸款明細。
          </p>

          {/* Recipient (fixed to the signed-in account) */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1.5">收件人 Email</label>
            {isLoggedIn ? (
              <div className="w-full border border-gray-100 bg-gray-50 rounded-lg px-3 py-2.5 text-sm text-gray-700">
                {accountEmail || '（此帳號沒有 Email）'}
              </div>
            ) : (
              <div className="w-full rounded-lg px-3 py-2.5 text-sm bg-amber-50 text-amber-700">
                寄送報表需要登入，報表會寄到你登入帳號的 Email。
              </div>
            )}
          </div>

          {/* Preview Info */}
          <div className="bg-gray-50 rounded-xl p-4 space-y-2">
            <div className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">報表預覽摘要</div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">淨資產</span>
              <span className="font-bold text-indigo-600">NT$ {f.num(netWorth)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">總資產</span>
              <span className="font-semibold text-emerald-600">NT$ {f.num(totalAssets)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">總負債</span>
              <span className="font-semibold text-rose-600">NT$ {f.num(totalLiabilities)}</span>
            </div>
            <div className="flex justify-between text-sm border-t border-gray-200 pt-2 mt-2">
              <span className="text-gray-600">本月結餘</span>
              <span className={`font-semibold ${monthlyNetCashFlow >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                NT$ {f.num(monthlyNetCashFlow)}
              </span>
            </div>
          </div>

          {/* Result Message */}
          {result && (
            <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${
              result.success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}>
              {result.success
                ? <CheckCircle className="w-4 h-4 mt-0.5 shrink-0" />
                : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              }
              <span>{result.message}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
          <button
            onClick={() => onClose()}
            className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSend}
            disabled={sending || !isLoggedIn || !accountEmail || syncing}
            title={syncing ? '雲端資料載入中，請稍候' : undefined}
            className="flex items-center gap-2 px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                寄送中...
              </>
            ) : syncing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                資料載入中...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                立即寄送
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
