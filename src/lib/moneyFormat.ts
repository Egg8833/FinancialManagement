/**
 * 全站金額 / 股數格式化。隱藏金額(showValues = false)時一律顯示遮罩,
 * 新增畫面請用這裡的函式(或 useMoneyFormat),不要自己 toLocaleString,才不會漏掉隱藏。
 * 個人財務的比率(負債比、持股報酬率、持股占比)用 pct 一併遮罩;
 * 市場行情(個股今日漲跌 %)、每股價格不屬於個人資產數字,不遮罩。
 */
export const MASK = '****';

export type MoneyFormat = {
  show: boolean;
  /** 整數金額(四捨五入、千分位),不帶幣別 */
  num: (n: number) => string;
  /** 保留小數的金額/數量(千分位,預設最多 3 位小數),不帶幣別 */
  dec: (n: number, maxDigits?: number) => string;
  /** 帶幣別:NT$1,234 / $1,234 */
  money: (n: number, currency?: 'TWD' | 'USD' | string) => string;
  /** 帶正負號:+1,234 / −1,234 */
  signed: (n: number) => string;
  /** 帶正負號與幣別:+NT$1,234 / −$50 */
  signedMoney: (n: number, currency?: 'TWD' | 'USD' | string) => string;
  /** 以「萬」為單位(窄欄用) */
  wan: (n: number, digits?: number) => string;
  /** 股數(可能有小數,美股零股) */
  qty: (n: number) => string;
  /** 個人財務比率:56.1% / 帶正負號 +2.28%;隱藏金額時遮罩 */
  pct: (n: number, digits?: number, signed?: boolean) => string;
};

// toLocaleString 每次呼叫都會重建 Intl.NumberFormat(很慢、全站數百個數字),共用快取的格式器
const formatters = new Map<number, Intl.NumberFormat>();
/** 千分位、最多 maxDigits 位小數(等同 n.toLocaleString('en-US', { maximumFractionDigits })) */
export function grouped(n: number, maxDigits = 3): string {
  let f = formatters.get(maxDigits);
  if (!f) { f = new Intl.NumberFormat('en-US', { maximumFractionDigits: maxDigits }); formatters.set(maxDigits, f); }
  return f.format(n);
}

const int = (n: number) => grouped(Math.round(n));

/** 不遮罩的帶幣別金額;只給「外層已判斷過 showValues」的地方用,其他請用 makeMoneyFormat / useMoneyFormat */
export function formatMoney(n: number, currency: 'TWD' | 'USD' | string = 'TWD'): string {
  return `${n < 0 ? '−' : ''}${currency === 'USD' ? '$' : 'NT$'}${int(Math.abs(n))}`;
}

/** 每股價格、每股股利:最多 4 位小數,去掉 7.000001 這類浮點數誤差 */
export const perShareText = (n: number): string => grouped(n, 4);

export function makeMoneyFormat(show: boolean): MoneyFormat {
  const guard = <A extends unknown[]>(f: (...a: A) => string) => (...a: A) => (show ? f(...a) : MASK);
  return {
    show,
    num: guard((n: number) => int(n)),
    dec: guard((n: number, maxDigits = 3) => grouped(n, maxDigits)),
    money: guard(formatMoney),
    signed: guard((n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${int(Math.abs(n))}`),
    signedMoney: guard((n: number, currency?: string) => `${n > 0 ? '+' : ''}${formatMoney(n, currency)}`),
    wan: guard((n: number, digits = 1) =>
      `${grouped(n / 10_000, digits)}萬`),
    qty: guard((n: number) => grouped(n, 4)),
    pct: guard((n: number, digits = 1, signed = false) => `${signed && n >= 0 ? '+' : ''}${n.toFixed(digits)}%`),
  };
}
