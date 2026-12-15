import type { AnnualEntryCategory } from '../../types';

/** 一次性收入類別(股利由股票頁自動計入,手動也可補記) */
export const INCOME_ENTRY_CATS: { key: AnnualEntryCategory; label: string }[] = [
  { key: 'other_income', label: '其他收入' },
  { key: 'bonus',        label: '業績獎金' },
  { key: 'dividend',     label: '股利收入' },
];

/** 一次性支出類別 */
export const EXPENSE_ENTRY_CATS: { key: AnnualEntryCategory; label: string }[] = [
  { key: 'one_time_expense', label: '其他支出' },
  { key: 'travel',           label: '旅遊'     },
  { key: 'medical',          label: '醫療/健康' },
  { key: 'equipment',        label: '設備購置' },
];

/** 固定支出的自訂類別下拉選項;沒有自訂類別時不顯示 */
export const customCategoryOptions = (categories: string[]): { value: string; label: string }[] =>
  categories.length === 0 ? [] : [{ value: '', label: '不分類' }, ...categories.map(c => ({ value: c, label: c }))];

/** 名稱或類別是否含有搜尋文字(不分大小寫);沒有搜尋時全部符合 */
export const matchesKeyword = (name: string, keyword: string, category?: string): boolean =>
  !keyword || `${name} ${category ?? ''}`.toLowerCase().includes(keyword.toLowerCase());
