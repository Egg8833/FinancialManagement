/** 表單檢查:回傳「欄位 → 錯誤說明」,空物件表示可以送出。錯誤文字直接顯示在欄位下方。 */
import { isValidSymbol } from './symbolValidation';

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

export const hasErrors = (errors: FieldErrors): boolean => Object.values(errors).some(Boolean);

const blank = (v: string) => v.trim() === '';

/**
 * 輸入當下就顯示的錯誤:只留已經填了值的欄位(例如繳款日填 84),
 * 「請填寫」這類空白錯誤等按下送出才出現,避免一打開表單就滿是紅字
 */
export function liveErrors<K extends string>(errors: FieldErrors<K>, draft: Partial<Record<K, string>>): FieldErrors<K> {
  return Object.fromEntries(
    Object.entries(errors).filter(([k]) => (draft[k as K] ?? '').trim() !== ''),
  ) as FieldErrors<K>;
}

/** 去掉沒有錯誤的欄位 */
function clean<K extends string>(errors: Record<K, string | false | undefined>): FieldErrors<K> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors<K>;
}

// ─── 貸款 ──────────────────────────────────────────────────────────────────────

export type LoanDraft = {
  name: string;
  principal: string;
  initialPrincipal: string;
  rate: string;
  payment: string;
  payDay: string;
  remainPeriods: string;
  totalPeriods: string;
};

const badCount = (v: string) => !blank(v) && (!Number.isInteger(Number(v)) || Number(v) < 0) && '請填 0 以上的整數';

export function validateLoan(d: LoanDraft, type: 'installment' | 'revolving'): FieldErrors<keyof LoanDraft> {
  const principal = Number(d.principal), initial = Number(d.initialPrincipal);
  const day = Number(d.payDay), remain = Number(d.remainPeriods), total = Number(d.totalPeriods);
  const installment = type === 'installment';
  return clean({
    name: blank(d.name) && '請填寫名稱',
    principal: blank(d.principal) ? '請填寫目前餘額'
      : principal < 0 ? '不能是負數'
      : initial > 0 && principal > initial && '不能大於初始貸款金額',
    initialPrincipal: initial < 0 && '不能是負數',
    rate: !blank(d.rate) && !(Number(d.rate) >= 0 && Number(d.rate) <= 100) && '請填 0 到 100',
    payment: Number(d.payment) < 0 && '不能是負數',
    payDay: installment && !blank(d.payDay) && !(Number.isInteger(day) && day >= 1 && day <= 31) && '請填 1 到 31',
    remainPeriods: installment && (badCount(d.remainPeriods) || (total > 0 && remain > total && `不能大於總期數 ${total}`)),
    totalPeriods: installment && badCount(d.totalPeriods),
  });
}

/** 不擋存檔的提醒:月付低於每月利息,本金只會越來越多。剛好等於利息(寬限期)屬正常 */
export function loanHint(d: Pick<LoanDraft, 'principal' | 'rate' | 'payment'>): string {
  const interest = Number(d.principal) * Number(d.rate) / 100 / 12;
  const payment = Number(d.payment);
  if (!(payment > 0) || !(interest > 0) || payment >= Math.floor(interest)) return '';
  return `每月利息約 ${Math.round(interest).toLocaleString('en-US')} 元，月付比利息少，這樣永遠還不完。請確認金額。`;
}

// ─── 持股 ──────────────────────────────────────────────────────────────────────

export function validateHolding(d: { symbol: string; shares: string; cost: string }): FieldErrors<'symbol' | 'shares' | 'cost'> {
  return clean({
    symbol: blank(d.symbol) ? '請填寫代號' : !isValidSymbol(d.symbol.trim()) && '請填代號，例如 2330 或 AAPL',
    shares: blank(d.shares) ? '請填寫數量' : !(Number(d.shares) > 0) && '數量要大於 0',
    cost: blank(d.cost) ? '請填寫總成本' : Number(d.cost) < 0 && '不能是負數',
  });
}

// ─── 質押借款 ──────────────────────────────────────────────────────────────────

export function validatePledge(d: { name: string; value: string; apy: string; borrowDate: string; repayDate: string }): FieldErrors<'name' | 'value' | 'apy' | 'repayDate'> {
  return clean({
    name: blank(d.name) && '請填寫名稱',
    value: blank(d.value) ? '請填寫借款金額' : !(Number(d.value) > 0) && '金額要大於 0',
    apy: !blank(d.apy) && !(Number(d.apy) >= 0 && Number(d.apy) <= 100) && '請填 0 到 100',
    repayDate: !!d.borrowDate && !!d.repayDate && d.repayDate < d.borrowDate && '不能早於借款日',
  });
}

// ─── 收支、資產、負債項目 ──────────────────────────────────────────────────────

/** allowZero:修改既有項目時可以存 0(例如這個月沒有這筆支出) */
export function validateEntry(d: { name: string; amount: string }, { allowZero = false } = {}): FieldErrors<'name' | 'amount'> {
  const amount = Number(d.amount);
  return clean({
    name: blank(d.name) && '請輸入名稱',
    amount: blank(d.amount) ? '請輸入金額' : amount < 0 ? '不能是負數' : !allowZero && !(amount > 0) && '金額要大於 0',
  });
}
