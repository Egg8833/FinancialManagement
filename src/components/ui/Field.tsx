import type { ReactNode } from 'react';

/** 全站輸入框的共用樣式:淺灰框、選取時紫框、有錯誤時紅框 */
export function inputClass(error?: string | false, extra = ''): string {
  return `w-full border rounded-lg px-3 py-2 text-sm bg-white text-gray-900 outline-none transition-colors ${
    error ? 'border-rose-400 focus:border-rose-500' : 'border-gray-300 focus:border-indigo-500'
  } ${extra}`;
}

/** 表單按鈕:主要動作一律紫色實心,取消為灰底 */
export const primaryButton = 'inline-flex items-center justify-center gap-1.5 min-h-10 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed';
export const secondaryButton = 'inline-flex items-center justify-center gap-1.5 min-h-10 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors';

/** 區塊標題旁的「＋ 新增」 */
export const addButton = 'inline-flex items-center gap-1 min-h-9 px-3 rounded-lg text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors';

/** 表單底部:靠右,取消在左、主要動作在右。省略 onSubmit 時按鈕送出所在的 <form> */
export function FormActions({ submitLabel, onSubmit, onCancel, disabled, className = '' }: {
  submitLabel: string;
  onSubmit?: () => void;
  onCancel: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex justify-end gap-2 ${className}`}>
      <button type="button" onClick={onCancel} className={secondaryButton}>取消</button>
      <button type={onSubmit ? 'button' : 'submit'} onClick={onSubmit} disabled={disabled} className={primaryButton}>{submitLabel}</button>
    </div>
  );
}

/** 欄位:標題、輸入框、下方的錯誤或說明。錯誤優先於說明;required 在標題後加紅色 * */
export function Field({ label, error, hint, required, className = '', children }: {
  label: ReactNode;
  error?: string | false;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className} data-invalid={error ? '' : undefined}>
      <label className="block text-xs text-gray-500">
        <span className="block mb-1">
          {label}
          {required && <span className="ml-0.5 text-rose-500" aria-hidden>*</span>}
          {required && <span className="sr-only">（必填）</span>}
        </span>
        {children}
      </label>
      {error
        ? <p role="alert" className="mt-1 text-xs text-rose-600">{error}</p>
        : hint && <div className="mt-1 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

/** 送出失敗後把游標移到表單內第一個有錯誤的欄位 */
export function focusFirstError(form: HTMLElement | null) {
  requestAnimationFrame(() => {
    form?.querySelector<HTMLElement>('[data-invalid] input, [data-invalid] select')?.focus();
  });
}
