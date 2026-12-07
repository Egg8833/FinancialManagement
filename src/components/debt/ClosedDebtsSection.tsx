"use client";

import { useMemo, useState } from 'react';
import { Archive, ChevronDown, ChevronUp, RotateCcw, Trash2 } from 'lucide-react';
import { useLoanContext } from '../../context/LoanContext';
import { useToast } from '../../context/ToastContext';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { originalPrincipal } from '../../lib/debtRepayment';
import { isBorrow } from '../../lib/stakingType';

type Row = {
  key: string;
  kind: 'pledge' | 'loan';
  id: string;
  name: string;
  sub: string;
  closedDate: string;
  principal: number;
};

/** 負債頁:已還清的質押與信貸(不計入目前負債,保留供年度借款成本計算) */
export function ClosedDebtsSection() {
  const { allLoans, allStakingItems, reopenLoanItem, reopenStakingItem, setLoans, setStakingItems } = useLoanContext();
  const { toast } = useToast();
  const f = useMoneyFormat();
  const [open, setOpen] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const rows = useMemo<Row[]>(() => [
    ...allStakingItems
      .filter(s => s.closedDate && isBorrow(s))
      .map(s => ({
        key: `p-${s.id}`, kind: 'pledge' as const, id: s.id, name: s.name, sub: `質押・${s.protocol}`,
        closedDate: s.closedDate!, principal: originalPrincipal(s),
      })),
    ...allLoans
      .filter(l => l.closedDate)
      .map(l => ({
        key: `l-${l.id}`, kind: 'loan' as const, id: l.id, name: l.name, sub: `信貸・${l.bank}`,
        closedDate: l.closedDate!, principal: l.initialPrincipal ?? l.principal,
      })),
  ].sort((a, b) => b.closedDate.localeCompare(a.closedDate)), [allLoans, allStakingItems]);

  if (rows.length === 0) return null;

  const reopen = (r: Row) => {
    if (r.kind === 'pledge') reopenStakingItem(r.id); else reopenLoanItem(r.id);
    toast(`已將「${r.name}」恢復為進行中`, 'info');
  };
  const remove = (r: Row) => {
    if (r.kind === 'pledge') setStakingItems(prev => prev.filter(s => s.id !== r.id));
    else setLoans(prev => prev.filter(l => l.id !== r.id));
    setConfirmKey(null);
    toast(`已永久刪除「${r.name}」`, 'info');
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm mt-6 overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 font-bold text-gray-700">
          <Archive className="w-4 h-4 text-gray-400" /> 已還清（{rows.length}）
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>
      {open && (
        <div className="border-t border-gray-100 divide-y divide-gray-50">
          {rows.map(r => (
            <div key={r.key} className="px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-800 truncate">{r.name}</p>
                <p className="text-xs text-gray-400">{r.sub}・{r.closedDate} 還清・本金 {f.num(r.principal)}</p>
              </div>
              {confirmKey === r.key ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-rose-600">刪除後不再計入年度借款成本，確定？</span>
                  <button onClick={() => remove(r)} className="px-2 py-1 rounded bg-rose-600 text-white">刪除</button>
                  <button onClick={() => setConfirmKey(null)} className="px-2 py-1 rounded bg-gray-200 text-gray-700">取消</button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button onClick={() => reopen(r)} className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-1" title="改回進行中">
                    <RotateCcw className="w-3.5 h-3.5" /> 復原
                  </button>
                  <button onClick={() => setConfirmKey(r.key)} className="p-1.5 text-gray-300 hover:text-rose-500" aria-label={`永久刪除 ${r.name}`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
          <p className="px-5 py-3 text-[11px] text-gray-400">
            已還清的借款不計入目前負債、每月還款與質押維持率；還清前付的利息仍算在「年度借款成本」。
          </p>
        </div>
      )}
    </div>
  );
}
