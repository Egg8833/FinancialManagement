"use client";

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { ShieldCheck, ShieldAlert, Download, X } from 'lucide-react';
import { useAssetContext } from '../context/AssetContext';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useLoanContext } from '../context/LoanContext';
import { useSettingsContext } from '../context/SettingsContext';
import { useStockContext } from '../context/StockContext';
import { useToast } from '../context/ToastContext';
import { localDateStr } from '../lib/dateUtils';

function daysSince(isoDate: string): number {
  if (!isoDate) return Infinity;
  return Math.floor((Date.now() - new Date(isoDate).getTime()) / 86_400_000);
}

export function BackupBanner() {
  const { lastExportDate, setLastExportDate } = useSettingsContext();
  const { stockItems } = useStockContext();
  const { borrowingLimits, allLoans: loans, allStakingItems: stakingItems } = useLoanContext();
  const { annualEntries, cashflowTemplate, monthlyRecords } = useCashFlowContext();
  const { assets, liabilities, snapshots } = useAssetContext();
  const { toast } = useToast();
  const { status: sessionStatus } = useSession();
  const isGoogleLinked = sessionStatus === 'authenticated';
  const [dismissed, setDismissed] = useState(false);

  const days = daysSince(lastExportDate);
  const neverExported = !lastExportDate;
  const isOverdue = days >= 7;

  if (dismissed && !isOverdue) return null;

  const handleExportNow = () => {
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      assets: assets,
      liabilities: liabilities,
      stakingItems: stakingItems,
      loans: loans,
      stockItems: stockItems,
      monthlyRecords: monthlyRecords,
      cashflowTemplate: cashflowTemplate,
      incomeItems: cashflowTemplate.income,
      expenseItems: cashflowTemplate.expense,
      annualEntries: annualEntries,
      snapshots: snapshots,
      borrowingLimits: borrowingLimits,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compass-backup-${localDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setLastExportDate(new Date().toISOString());
    toast('資料已匯出備份');
    setDismissed(true);
  };

  if (isOverdue || neverExported) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-3">
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
          <p className="flex-1 text-sm text-amber-800 font-medium">
            {isGoogleLinked
              ? `${neverExported ? '您尚未匯出過本機備份' : `距上次匯出備份已 ${days} 天`}，資料已同步雲端，仍建議額外保留一份 JSON 備份。`
              : `${neverExported ? '您尚未備份過資料' : `距上次備份已 ${days} 天`}，建議立即備份以避免資料遺失。`}
          </p>
          <button
            onClick={handleExportNow}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            立即備份
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="p-1 text-amber-400 hover:text-amber-600 transition-colors shrink-0"
            title="暫時忽略"
            aria-label="暫時忽略備份提醒"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-3">
      <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
        <p className="flex-1 text-sm text-emerald-700">
          上次備份：{days === 0 ? '今天' : `${days} 天前`}
        </p>
        <button
          onClick={handleExportNow}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 text-xs font-semibold rounded-lg transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          備份
        </button>
        <button
          onClick={() => setDismissed(true)}
          className="p-1 text-emerald-400 hover:text-emerald-600 transition-colors shrink-0"
          title="關閉"
          aria-label="關閉備份狀態"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
