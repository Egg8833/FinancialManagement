/** 金額輸入的單位換算（資料一律以「元」儲存，輸入時可用「萬」） */

export type AmountUnit = '萬' | '元';

export const UNIT_MULTIPLIER: Record<AmountUnit, number> = { 萬: 10000, 元: 1 };

/** 元（字串）→ 指定單位的輸入文字；萬最多保留 4 位小數並去掉多餘的 0 */
export function yuanToUnitText(yuan: string, unit: AmountUnit): string {
  if (yuan.trim() === '') return '';
  const n = Number(yuan);
  if (!Number.isFinite(n)) return '';
  if (unit === '元') return String(Math.round(n));
  return String(Number((n / 10000).toFixed(4)));
}

/** 使用者輸入的文字（可含千分位逗號）→ 元（字串）；空白或無效回傳空字串 */
export function unitTextToYuan(text: string, unit: AmountUnit): string {
  const cleaned = text.replace(/[,\s，]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return '';
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return '';
  return String(Math.round(n * UNIT_MULTIPLIER[unit]));
}

/** 只允許數字、一個小數點、開頭負號與千分位逗號，避免手機鍵盤打進其他字元 */
export function sanitizeAmountText(text: string): string {
  let s = text.replace(/[^\d.,，-]/g, '');
  s = s.replace(/(?!^)-/g, '');
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) s = s.slice(0, firstDot + 1) + s.slice(firstDot + 1).replace(/\./g, '');
  return s;
}

/** 日常收支超過這個金額時,多半是單位選錯 */
const LARGE_DAILY_AMOUNT = 1_000_000;
export const isUnusuallyLarge = (yuan: string): boolean => Math.abs(Number(yuan)) >= LARGE_DAILY_AMOUNT;

/** 輸入框旁的換算提示文字 */
export function amountHint(yuan: string, unit: AmountUnit): string {
  if (yuan === '') return '';
  const n = Number(yuan);
  if (!Number.isFinite(n)) return '';
  if (unit === '萬') return `= ${n.toLocaleString('en-US')} 元`;
  const wan = n / 10000;
  return Math.abs(wan) >= 1 ? `= ${Number(wan.toFixed(2)).toLocaleString('en-US')} 萬` : '';
}
