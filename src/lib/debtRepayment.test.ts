import { describe, it, expect } from 'vitest';
import type { LoanItem, PledgeItem } from '../types';
import {
  closeLoan, closePledge, isActive, originalPrincipal, principalOn, reopenLoan, reopenPledge, repayPledge,
} from './debtRepayment';

const pledge = (over: Partial<PledgeItem> = {}): PledgeItem => ({
  id: 's1', name: '質押', protocol: '國泰', amount: 1, value: 100_000, apy: 2.5, ...over,
});

describe('repayPledge 部分還款', () => {
  it('本金減少並記錄還款', () => {
    const r = repayPledge(pledge(), '2026-03-01', 30_000);
    expect(r.value).toBe(70_000);
    expect(r.repayments).toHaveLength(1);
    expect(r.repayments![0]).toMatchObject({ date: '2026-03-01', amount: 30_000 });
    expect(r.closedDate).toBeUndefined();
  });

  it('0 或負數不變更,回傳原物件', () => {
    const s = pledge();
    expect(repayPledge(s, '2026-03-01', 0)).toBe(s);
    expect(repayPledge(s, '2026-03-01', -5)).toBe(s);
  });

  it('還款 ≥ 本金視為還清,金額以本金為上限', () => {
    const r = repayPledge(pledge(), '2026-03-01', 150_000);
    expect(r.value).toBe(0);
    expect(r.closedDate).toBe('2026-03-01');
    expect(r.repayments).toEqual([expect.objectContaining({ amount: 100_000, final: true })]);
    expect(isActive(r)).toBe(false);
  });
});

describe('closePledge / reopenPledge', () => {
  it('還清後復原:本金恢復、只移除還清那一筆', () => {
    const partial = repayPledge(pledge(), '2026-02-01', 20_000);
    const closed = closePledge(partial, '2026-05-01');
    expect(closed.value).toBe(0);
    expect(closed.repayments).toHaveLength(2);

    const reopened = reopenPledge(closed);
    expect(reopened.value).toBe(80_000);
    expect(reopened.closedDate).toBeUndefined();
    expect(reopened.repayments).toEqual([expect.objectContaining({ date: '2026-02-01', amount: 20_000 })]);
    expect(isActive(reopened)).toBe(true);
  });

  it('沒有還清紀錄時復原不改本金', () => {
    const s = pledge({ closedDate: '2026-01-01' });
    expect(reopenPledge(s).value).toBe(100_000);
  });
});

describe('principalOn / originalPrincipal', () => {
  const s = repayPledge(repayPledge(pledge(), '2026-02-01', 20_000), '2026-04-01', 30_000);

  it('某天的本金 = 目前本金 + 之後才發生的還款(還款當天起生效)', () => {
    expect(s.value).toBe(50_000);
    expect(principalOn(s, '2026-01-15')).toBe(100_000);
    expect(principalOn(s, '2026-02-01')).toBe(80_000);
    expect(principalOn(s, '2026-03-31')).toBe(80_000);
    expect(principalOn(s, '2026-04-01')).toBe(50_000);
  });

  it('原始本金 = 目前本金 + 所有還款', () => {
    expect(originalPrincipal(s)).toBe(100_000);
    expect(originalPrincipal(closePledge(s, '2026-06-01'))).toBe(100_000);
  });
});

describe('closeLoan / reopenLoan', () => {
  it('標記與取消已還清,其他欄位不變', () => {
    const loan = { id: 'l1', name: '房貸', bank: '台銀', principal: 1 } as LoanItem;
    const closed = closeLoan(loan, '2026-06-30');
    expect(closed).toEqual({ ...loan, closedDate: '2026-06-30' });
    expect(isActive(closed)).toBe(false);
    expect(reopenLoan(closed)).toEqual(loan);
  });
});
