/** 公開工具頁共用的輸入框樣式與數字格式 */
export const FIELD = 'mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-base tabular-nums bg-white outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

/** 台股代號:4~6 碼數字,可接一個英文字母(例如 00679B) */
export const TW_CODE = /^\d{4,6}[A-Z]?$/;

export const num = (s: string) => Math.max(0, Number(s) || 0);
export const money = (n: number) => Math.round(n).toLocaleString('zh-TW');
