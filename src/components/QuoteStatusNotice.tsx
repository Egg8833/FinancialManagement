"use client";

import { useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useStockContext } from '../context/StockContext';
import { useQuoteStatus } from '../hooks/useQuoteStatus';

const MAX_LISTED = 5;

function listSymbols(symbols: string[]): string {
  const head = symbols.slice(0, MAX_LISTED).join('、');
  return symbols.length > MAX_LISTED ? `${head} 等 ${symbols.length} 檔` : head;
}

/** 股價查不到時的提示:說明哪些持股暫以成本計算,並可重試 */
export function QuoteStatusNotice({ className = '' }: { className?: string }) {
  const status = useQuoteStatus();
  const { refreshQuotes } = useStockContext();
  const [retrying, setRetrying] = useState(false);

  if (status.kind === 'ok') return null;

  const retry = async () => {
    setRetrying(true);
    try { await refreshQuotes(); } finally { setRetrying(false); }
  };

  const message = status.kind === 'failed'
    ? (status.missing.length > 0
      ? `股價暫時抓不到，${listSymbols(status.missing)} 先以買進成本計算，淨資產可能和實際不同。抓到股價前，不會自動記錄今天的淨值。`
      : '股價暫時抓不到最新價格，目前顯示的是上次的報價。')
    : `查不到 ${listSymbols(status.missing)} 的股價，先以買進成本計算。請確認股票代號是否正確。`;

  return (
    <div role="status" className={`flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 ${className}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">{message}</p>
      <button
        type="button"
        onClick={retry}
        disabled={retrying}
        className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60"
      >
        <RotateCcw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} aria-hidden />
        {retrying ? '重新抓取中…' : '重新抓取'}
      </button>
    </div>
  );
}
