"use client";
import { Plus } from 'lucide-react';
import type { CashFlowItem } from '../../types';
import { CashFlowRow } from './CashFlowRow';
import { AddFixedItemRow } from './AddFixedItemRow';
import { AutoInterestIncomeRow, AutoPledgeExpenseRow, AutoLoanExpenseRows, AutoPremiumExpenseRows } from './AutoItemRows';
import { matchesKeyword } from './entryCategories';
import { addButton } from '../ui/Field';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

interface Props {
  filterType: 'all' | 'income' | 'expense';
  incomeItems: CashFlowItem[];
  expenseItems: CashFlowItem[];
  isAddingIncome: boolean;
  setIsAddingIncome: (v: boolean) => void;
  isAddingExpense: boolean;
  setIsAddingExpense: (v: boolean) => void;
  debouncedKeyword: string;
  customCategories: string[];
  viewBaseExpense: number;
  /** 顯示中的月份 YYYY-MM(保費只列在繳費月份) */
  monthKey: string;
  onAddIncome: (name: string, amount: number, customCategory?: string) => void;
  onAddExpense: (name: string, amount: number, customCategory?: string) => void;
  onUpdate: (type: 'income' | 'expense', id: string, name: string, amount: number, customCategory?: string) => void;
  onDelete: (type: 'income' | 'expense', id: string) => void;
}

export function FixedItemsSection({
  filterType, incomeItems, expenseItems,
  isAddingIncome, setIsAddingIncome,
  isAddingExpense, setIsAddingExpense,
  debouncedKeyword, customCategories,
  viewBaseExpense, monthKey,
  onAddIncome, onAddExpense, onUpdate, onDelete,
}: Props) {
  const fmt = useMoneyFormat();
  const filtered = (items: CashFlowItem[]) =>
    items.filter(item => matchesKeyword(item.name, debouncedKeyword, item.customCategory));

  const shownIncome = filterType === 'expense' ? [] : filtered(incomeItems);
  const shownExpense = filterType === 'income' ? [] : filtered(expenseItems);
  // 搜尋時只列符合的項目(自動帶入的列不參與搜尋),沒有符合就說明
  const searching = !!debouncedKeyword;
  const noMatch = <div className="p-8 text-center text-gray-400 text-sm">找不到符合「{debouncedKeyword}」的項目</div>;

  return (
    <>
      <div className="flex items-center gap-2 mb-4">
        <h2 className="text-base font-bold text-gray-900">本月收支項目</h2>
        <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">從這個月起套用，過去月份不變</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        {filterType !== 'expense' && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-600">固定收入</h3>
              <button onClick={() => setIsAddingIncome(true)} aria-label="新增固定收入" className={addButton}>
                <Plus className="w-3.5 h-3.5" /> 新增
              </button>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
              <div className="divide-y divide-gray-50">
                {isAddingIncome && (
                  <AddFixedItemRow type="income" customCategories={customCategories} onConfirm={onAddIncome} onCancel={() => setIsAddingIncome(false)} />
                )}
                {shownIncome.map(item => (
                  <CashFlowRow key={item.id} item={item} type="income" customCategories={customCategories}
                    onUpdate={(n, a, c) => onUpdate('income', item.id, n, a, c)}
                    onDelete={() => onDelete('income', item.id)}
                  />
                ))}
                {searching && shownIncome.length === 0 && noMatch}
                {!searching && <AutoInterestIncomeRow />}
                {!searching && incomeItems.length === 0 && !isAddingIncome && (
                  <div className="p-8 text-center text-gray-400 text-sm">尚無固定收入項目</div>
                )}
              </div>
            </div>
          </div>
        )}

        {filterType !== 'income' && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-600">固定支出</h3>
              <button onClick={() => setIsAddingExpense(true)} aria-label="新增固定支出" className={addButton}>
                <Plus className="w-3.5 h-3.5" /> 新增
              </button>
            </div>
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
              <div className="divide-y divide-gray-50">
                {isAddingExpense && (
                  <AddFixedItemRow type="expense" customCategories={customCategories} onConfirm={onAddExpense} onCancel={() => setIsAddingExpense(false)} />
                )}
                {shownExpense.map(item => (
                  <CashFlowRow key={item.id} item={item} type="expense" customCategories={customCategories}
                    onUpdate={(n, a, c) => onUpdate('expense', item.id, n, a, c)}
                    onDelete={() => onDelete('expense', item.id)}
                  />
                ))}
                {searching && shownExpense.length === 0 && noMatch}
                {!searching && <>
                  <AutoPledgeExpenseRow />
                  <AutoLoanExpenseRows />
                  <AutoPremiumExpenseRows monthKey={monthKey} />
                </>}
                {!searching && expenseItems.length === 0 && !isAddingExpense && (
                  <div className="p-8 text-center text-gray-400 text-sm">尚無固定支出項目</div>
                )}
              </div>
              <div className="border-t-2 border-gray-100 px-4 py-3 flex items-center justify-between bg-gray-50">
                <span className="text-sm font-bold text-gray-600">固定支出合計</span>
                <span className="text-base font-bold text-emerald-600">{fmt.money(viewBaseExpense)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
