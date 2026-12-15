/** 持倉列共用的數字格式化 */
export const money = (n: number, digits = 0) => n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** 台股慣例:漲紅跌綠 */
export const tone = (n: number) => (n >= 0 ? 'text-rose-600' : 'text-emerald-600');
