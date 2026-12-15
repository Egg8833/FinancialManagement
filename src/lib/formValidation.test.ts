import { describe, it, expect } from 'vitest';
import { validateLoan, loanHint, validateHolding, validatePledge, validateEntry, hasErrors, liveErrors, type LoanDraft } from './formValidation';

const loan: LoanDraft = {
  name: '信貸', principal: '300000', initialPrincipal: '500000', rate: '2.5', payment: '10000',
  payDay: '5', remainPeriods: '30', totalPeriods: '36',
};

describe('validateLoan', () => {
  it('正確的資料沒有錯誤', () => {
    expect(validateLoan(loan, 'installment')).toEqual({});
  });

  it('名稱與目前餘額必填', () => {
    const e = validateLoan({ ...loan, name: ' ', principal: '' }, 'installment');
    expect(e).toMatchObject({ name: '請填寫名稱', principal: '請填寫目前餘額' });
  });

  it('繳款日只能是 1 到 31 的整數', () => {
    for (const payDay of ['45', '0', '1.5']) expect(validateLoan({ ...loan, payDay }, 'installment').payDay).toBe('請填 1 到 31');
    expect(validateLoan({ ...loan, payDay: '' }, 'installment').payDay).toBeUndefined();
  });

  it('剩餘期數不能大於總期數', () => {
    expect(validateLoan({ ...loan, remainPeriods: '60' }, 'installment').remainPeriods).toBe('不能大於總期數 36');
  });

  it('目前餘額不能大於初始金額', () => {
    expect(validateLoan({ ...loan, principal: '600000' }, 'installment').principal).toBe('不能大於初始貸款金額');
  });

  it('利率不能是負數或超過 100', () => {
    expect(validateLoan({ ...loan, rate: '-1' }, 'installment').rate).toBe('請填 0 到 100');
  });

  it('循環借款不檢查期數與繳款日', () => {
    expect(validateLoan({ ...loan, payDay: '45', remainPeriods: '60' }, 'revolving')).toEqual({});
  });
});

describe('loanHint', () => {
  it('月付低於每月利息時提醒永遠還不完', () => {
    expect(loanHint({ ...loan, payment: '100' })).toContain('還不完');
  });
  it('只繳利息(寬限期)不提醒,月付沒填也不提醒', () => {
    expect(loanHint({ ...loan, principal: '1200000', rate: '2', payment: '2000' })).toBe('');
    expect(loanHint({ ...loan, payment: '' })).toBe('');
  });
});

describe('validateHolding', () => {
  it('代號、數量、成本必填', () => {
    expect(validateHolding({ symbol: '', shares: '', cost: '' })).toEqual({
      symbol: '請填寫代號', shares: '請填寫數量', cost: '請填寫總成本',
    });
  });
  it('代號格式不對、數量不是正數', () => {
    expect(validateHolding({ symbol: '台積電', shares: '0', cost: '0' })).toEqual({
      symbol: '請填代號，例如 2330 或 AAPL', shares: '數量要大於 0',
    });
  });
});

describe('validatePledge', () => {
  it('名稱與借款金額必填,償還日不能早於借款日', () => {
    const e = validatePledge({ name: '', value: '', apy: '', borrowDate: '2026-12-10', repayDate: '2026-12-01' });
    expect(e).toEqual({ name: '請填寫名稱', value: '請填寫借款金額', repayDate: '不能早於借款日' });
    expect(hasErrors(e)).toBe(true);
    expect(hasErrors({})).toBe(false);
  });
});

describe('validateEntry(收支、資產、負債的名稱與金額)', () => {
  it('名稱與金額必填', () => {
    expect(validateEntry({ name: ' ', amount: '' })).toEqual({ name: '請輸入名稱', amount: '請輸入金額' });
  });
  it('新增時金額要大於 0;允許 0 時(這個月沒有這筆)可以存 0', () => {
    expect(validateEntry({ name: '房租', amount: '0' })).toEqual({ amount: '金額要大於 0' });
    expect(validateEntry({ name: '房租', amount: '0' }, { allowZero: true })).toEqual({});
  });
  it('不接受負數', () => {
    expect(validateEntry({ name: '房租', amount: '-5' }, { allowZero: true })).toEqual({ amount: '不能是負數' });
  });
});

describe('liveErrors', () => {
  it('只留已填值的欄位錯誤(繳款日 84 立刻提示,空白名稱等送出再說)', () => {
    const d: LoanDraft = { name: '', principal: '', initialPrincipal: '', rate: '', payment: '', payDay: '84', remainPeriods: '', totalPeriods: '' };
    const live = liveErrors(validateLoan(d, 'installment'), d);
    expect(live).toEqual({ payDay: '請填 1 到 31' });
  });
});
