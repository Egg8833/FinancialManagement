"use client";

import { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import { CheckCircle, XCircle, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastOptions {
  action?: ToastAction;
  /** 顯示毫秒數,預設 3000;帶 action 時預設 6000 */
  duration?: number;
  /** 留在畫面上直到使用者關掉(例如雲端載入失敗);相同訊息只顯示一則 */
  sticky?: boolean;
}

interface Toast {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
  sticky?: boolean;
}

interface ToastContextType {
  toast: (message: string, type?: ToastType, options?: ToastOptions) => void;
  /** 「已刪除・復原」:按下復原會執行 onUndo */
  undoToast: (message: string, onUndo: () => void) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle className="w-4 h-4 text-emerald-500 flex-shrink-0" />,
  error:   <XCircle    className="w-4 h-4 text-rose-500    flex-shrink-0" />,
  info:    <Info       className="w-4 h-4 text-indigo-500  flex-shrink-0" />,
};

const BG: Record<ToastType, string> = {
  success: 'border-emerald-100 bg-white',
  error:   'border-rose-100    bg-white',
  info:    'border-indigo-100  bg-white',
};

let _id = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const toast = useCallback((message: string, type: ToastType = 'success', options?: ToastOptions) => {
    const id = ++_id;
    // 動作成功後,先前的錯誤(例如「請輸入金額」)已經解決,不再留在畫面上
    const sticky = options?.sticky;
    setToasts(prev => {
      if (sticky && prev.some(t => t.sticky && t.message === message)) return prev;
      const kept = type === 'error' ? prev : prev.filter(t => t.type !== 'error' || t.sticky);
      return [...kept, { id, message, type, action: options?.action, sticky }];
    });
    if (!sticky) setTimeout(() => dismiss(id), options?.duration ?? (options?.action ? 6000 : 3000));
  }, [dismiss]);

  const undoToast = useCallback((message: string, onUndo: () => void) => {
    toast(message, 'info', { action: { label: '復原', onClick: onUndo } });
  }, [toast]);

  const value = useMemo(() => ({ toast, undoToast }), [toast, undoToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Toast 容器 */}
      <div className="fixed bottom-20 md:bottom-5 right-4 md:right-5 left-4 md:left-auto z-[100] items-end flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium text-gray-800 max-w-xs animate-in slide-in-from-right-4 fade-in duration-200 ${BG[t.type]}`}
          >
            {ICONS[t.type]}
            <span className="flex-1">{t.message}</span>
            {t.action && (
              <button
                onClick={() => { t.action!.onClick(); dismiss(t.id); }}
                className="shrink-0 px-2 py-0.5 -my-0.5 rounded-md text-indigo-600 font-semibold hover:bg-indigo-50 transition-colors"
              >
                {t.action.label}
              </button>
            )}
            <button
              onClick={() => dismiss(t.id)}
              className="text-gray-300 hover:text-gray-500 transition-colors"
              aria-label="關閉"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
