"use client";
import { useState } from 'react';
import { Wallet, Download } from 'lucide-react';
import type { StockItem, StockQuote } from '../../types';
import { downloadCSV } from '../../lib/stockCalc';
import { localDateStr } from '../../lib/dateUtils';
import { summarizeBrokerage, mergedStocksCsv, accountsCsv } from '../../lib/brokerageSummary';
import { MergedStockTable } from './brokerage/MergedStockTable';
import { AccountTable } from './brokerage/AccountTable';

export function BrokerageSummary({
  stockItems,
  stockQuotes,
  usdToTwd,
  dividendByItem,
}: {
  stockItems: StockItem[];
  stockQuotes: Record<string, StockQuote>;
  usdToTwd: number;
  /** 各持倉分攤到的已收現金股利（TWD），key 為 StockItem.id */
  dividendByItem: Map<string, number>;
}) {
  const [view, setView] = useState<'account' | 'stock'>('account');
  if (stockItems.length === 0) return null;

  const data = summarizeBrokerage(stockItems, stockQuotes, usdToTwd, dividendByItem);

  const exportCSV = () => {
    const today = localDateStr();
    if (view === 'stock') downloadCSV(`持股合併_${today}.csv`, mergedStocksCsv(data));
    else downloadCSV(`證券戶總覽_${today}.csv`, accountsCsv(data));
  };

  return (
    <div className="mt-8 bg-white rounded-2xl shadow-[0_2px_15px_rgba(0,0,0,0.03)] border border-gray-100 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex flex-wrap items-center gap-2">
        <Wallet className="w-4 h-4 text-indigo-600" />
        <h3 className="font-bold text-gray-900">證券戶總覽</h3>
        <span className="text-xs text-gray-400 ml-1">
          共 {data.accounts.length} 個證券戶 · {data.stocks.length} 檔標的（金額皆為 TWD）
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex gap-1 p-0.5 bg-gray-100 rounded-lg">
            {([['account', '依證券戶'], ['stock', '依股票合併']] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setView(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  view === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={exportCSV}
            title="匯出目前檢視為 CSV（可用 Excel 開啟）"
            className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-600 border border-gray-200 rounded-lg bg-white hover:text-indigo-600 hover:border-indigo-200"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      {view === 'stock' && <MergedStockTable data={data} />}
      {view === 'account' && <AccountTable data={data} />}
    </div>
  );
}
