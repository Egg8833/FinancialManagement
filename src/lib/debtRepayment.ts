import type { LoanItem, Repayment, StakingItem } from '../types';

/** 進行中(未標記已還清)的借款 */
export const isActive = (x: { closedDate?: string }) => !x.closedDate;

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `r${Date.now()}${Math.random()}`);

/**
 * 質押部分還款:本金減少並記錄還款。還款金額 ≥ 目前本金時視為還清。
 */
export function repayStaking(item: StakingItem, date: string, amount: number): StakingItem {
  const pay = Math.min(Math.max(0, amount), item.value);
  if (pay <= 0) return item;
  if (pay >= item.value) return closeStaking(item, date);
  return {
    ...item,
    value: item.value - pay,
    repayments: [...(item.repayments ?? []), { id: newId(), date, amount: pay }],
  };
}

/** 標記已還清:剩餘本金當天一次還清,保留紀錄供年度利息計算 */
export function closeStaking(item: StakingItem, date: string): StakingItem {
  const final: Repayment = { id: newId(), date, amount: item.value, final: true };
  return { ...item, value: 0, closedDate: date, repayments: [...(item.repayments ?? []), final] };
}

/** 復原已還清:移除還清那一筆,本金恢復 */
export function reopenStaking(item: StakingItem): StakingItem {
  const final = item.repayments?.find(r => r.final);
  const { closedDate: _closed, ...rest } = item;
  return {
    ...rest,
    value: item.value + (final?.amount ?? 0),
    repayments: (item.repayments ?? []).filter(r => !r.final),
  };
}

/** 某天(含)適用的本金 = 目前本金 + 該天之後才發生的還款 */
export function principalOn(item: StakingItem, day: string): number {
  return item.value + (item.repayments ?? []).filter(r => r.date > day).reduce((s, r) => s + r.amount, 0);
}

/** 借款期間借最多的本金(顯示用) */
export function originalPrincipal(item: StakingItem): number {
  return item.value + (item.repayments ?? []).reduce((s, r) => s + r.amount, 0);
}

export function closeLoan(loan: LoanItem, date: string): LoanItem {
  return { ...loan, closedDate: date };
}

export function reopenLoan(loan: LoanItem): LoanItem {
  const { closedDate: _closed, ...rest } = loan;
  return rest;
}
