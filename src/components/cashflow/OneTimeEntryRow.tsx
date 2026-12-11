"use client";
import { memo } from 'react';
import { Trash2 } from 'lucide-react';
import type { AnnualEntry } from '../../types';
import { isAutoEntry } from '../../lib/dividendIncome';
import { INCOME_ENTRY_CATS, EXPENSE_ENTRY_CATS } from './entryCategories';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

interface Props {
  entry: AnnualEntry;
  onDelete: () => void;
}

export const OneTimeEntryRow = memo(function OneTimeEntryRow({ entry, onDelete }: Props) {
  const mf = useMoneyFormat();
  const catLabel = [
    ...INCOME_ENTRY_CATS,
    ...EXPENSE_ENTRY_CATS,
  ].find(c => c.key === entry.category)?.label ?? entry.category;

  return (
    <div className="px-4 py-3 flex items-center justify-between hover:bg-gray-50 group transition-colors">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span className="text-sm font-medium text-gray-800 truncate">{entry.name}</span>
        <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-500">
          {catLabel}
        </span>
        {isAutoEntry(entry) && (
          <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-600" title="依股票頁的股利紀錄自動計入(除息月份);要排除請到股票頁刪除該筆股利">
            自動
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span className="font-bold text-sm tabular-nums text-gray-900">
          {mf.dec(entry.amount)}
        </span>
        {isAutoEntry(entry) ? <span className="w-[26px]" aria-hidden /> : (
        <div className="reveal-on-hover">
          <button
            aria-label={`刪除「${entry.name}」`}
            onClick={onDelete}
            className="p-1.5 rounded text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        )}
      </div>
    </div>
  );
});
