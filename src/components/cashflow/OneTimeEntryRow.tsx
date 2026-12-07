"use client";
import { memo } from 'react';
import { Trash2 } from 'lucide-react';
import type { AnnualEntry, AnnualEntryCategory } from '../../types';
import { isAutoEntry } from '../../lib/dividendIncome';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

const INCOME_ENTRY_CATS: { key: AnnualEntryCategory; label: string }[] = [
  { key: 'other_income', label: '其他收入' },
  { key: 'bonus',        label: '業績獎金' },
  { key: 'dividend',     label: '股利收入' },
];

const EXPENSE_ENTRY_CATS: { key: AnnualEntryCategory; label: string }[] = [
  { key: 'one_time_expense', label: '其他支出' },
  { key: 'travel',           label: '旅遊'     },
  { key: 'medical',          label: '醫療/健康' },
  { key: 'equipment',        label: '設備購置' },
];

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
        <div className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          <button
            aria-label="刪除"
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
