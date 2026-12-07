"use client";

import { createContext, useContext, ReactNode, useMemo, useCallback } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import type { LoanItem, StakingItem } from '../types';
import { addMonthsToDateStr } from '../lib/dateUtils';
import { buildDemoDataset } from '../lib/demoData';
import { closeLoan, closeStaking, isActive, reopenLoan, reopenStaking, repayStaking } from '../lib/debtRepayment';
import { isBorrow, isEarn } from '../lib/stakingType';
import { totalMonthlyLoanPayments } from '../lib/loanUtils';

interface LoanContextType {
  /** 進行中的信貸(不含已還清);目前負債、每月還款都以此計算 */
  loans: LoanItem[];
  /** 寫入作用於完整清單(含已還清) */
  setLoans: (v: LoanItem[] | ((p: LoanItem[]) => LoanItem[])) => void;
  /** 進行中的質押/生息(不含已還清) */
  stakingItems: StakingItem[];
  setStakingItems: (v: StakingItem[] | ((p: StakingItem[]) => StakingItem[])) => void;
  /** 含已還清:備份匯出、已還清清單、年度借款成本用 */
  allLoans: LoanItem[];
  allStakingItems: StakingItem[];
  repayStakingItem: (id: string, date: string, amount: number) => void;
  closeStakingItem: (id: string, date: string) => void;
  reopenStakingItem: (id: string) => void;
  closeLoanItem: (id: string, date: string) => void;
  reopenLoanItem: (id: string) => void;
  borrowingLimits: Record<string, number>;
  setBorrowingLimits: (v: Record<string, number> | ((p: Record<string, number>) => Record<string, number>)) => void;
  recordLoanPayment: (id: string) => void;
  undoLoanPayment: (id: string) => void;
  totalLoanMonthlyPayments: number;
  stakingBorrowInterest: number;
  stakingEarnTotal: number;
  stakingEarnIncome: number;
  clearLoanData: () => void;
}

const LoanContext = createContext<LoanContextType | undefined>(undefined);

export function useLoanContext() {
  const ctx = useContext(LoanContext);
  if (!ctx) throw new Error('useLoanContext must be used within a LoanProvider');
  return ctx;
}

// 訪客首次進站的範例（依今天動態產生日期，避免一進站就出現逾期提醒）；登入帳號預設為空
const DEMO = buildDemoDataset();
const DEFAULT_LOANS: LoanItem[] = DEMO.loans;
const DEFAULT_STAKING: StakingItem[] = DEMO.staking;
const EMPTY_LOANS: LoanItem[] = [];
const EMPTY_STAKING: StakingItem[] = [];

export function LoanProvider({ children }: { children: ReactNode }) {
  const [allLoans, setLoans] = useSyncedState<LoanItem[]>('loans', DEFAULT_LOANS, 'app-loans-v5', EMPTY_LOANS);
  const [allStakingItems, setStakingItems] = useSyncedState<StakingItem[]>('stakingItems', DEFAULT_STAKING, 'app-staking-v5', EMPTY_STAKING);
  // 已還清的保留在完整清單中(年度利息計算用),其餘計算只看進行中的
  const loans = useMemo(() => allLoans.filter(isActive), [allLoans]);
  const stakingItems = useMemo(() => allStakingItems.filter(isActive), [allStakingItems]);

  const updateStaking = useCallback((id: string, f: (s: StakingItem) => StakingItem) =>
    setStakingItems(prev => prev.map(s => (s.id === id ? f(s) : s))), [setStakingItems]);
  const updateLoan = useCallback((id: string, f: (l: LoanItem) => LoanItem) =>
    setLoans(prev => prev.map(l => (l.id === id ? f(l) : l))), [setLoans]);
  const repayStakingItem = useCallback((id: string, date: string, amount: number) =>
    updateStaking(id, s => repayStaking(s, date, amount)), [updateStaking]);
  const closeStakingItem = useCallback((id: string, date: string) =>
    updateStaking(id, s => closeStaking(s, date)), [updateStaking]);
  const reopenStakingItem = useCallback((id: string) => updateStaking(id, reopenStaking), [updateStaking]);
  const closeLoanItem = useCallback((id: string, date: string) =>
    updateLoan(id, l => closeLoan(l, date)), [updateLoan]);
  const reopenLoanItem = useCallback((id: string) => updateLoan(id, reopenLoan), [updateLoan]);
  const [borrowingLimits, setBorrowingLimits] = useSyncedState<Record<string, number>>('borrowingLimits', {}, 'app-borrowing-limits-v1');

  const borrowItems = useMemo(() => stakingItems.filter(i => isBorrow(i)), [stakingItems]);
  const earnItems   = useMemo(() => stakingItems.filter(i => isEarn(i)),  [stakingItems]);

  const stakingBorrowInterest    = useMemo(() => borrowItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [borrowItems]);
  const stakingEarnTotal         = useMemo(() => earnItems.reduce((s, i) => s + i.value, 0), [earnItems]);
  const stakingEarnIncome        = useMemo(() => earnItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [earnItems]);
  const totalLoanMonthlyPayments = useMemo(() => totalMonthlyLoanPayments(loans), [loans]);

  const recordLoanPayment = useCallback((id: string) => {
    setLoans(prev => prev.map(loan => {
      if (loan.id !== id || loan.loanType !== 'installment' || loan.remainingPeriods <= 0) return loan;
      let nextDate: string | undefined;
      if (loan.nextPaymentDate) {
        nextDate = addMonthsToDateStr(loan.nextPaymentDate, 1);
      }
      const interest = Math.round(loan.principal * loan.interestRate / 100 / 12);
      const principalReduction = loan.monthlyPayment - interest;
      return {
        ...loan,
        principal: Math.max(0, Math.round(loan.principal - principalReduction)),
        remainingPeriods: loan.remainingPeriods - 1,
        nextPaymentDate: nextDate,
      };
    }));
  }, [setLoans]);

  const undoLoanPayment = useCallback((id: string) => {
    setLoans(prev => prev.map(loan => {
      if (loan.id !== id || loan.loanType !== 'installment') return loan;
      let prevDate: string | undefined;
      if (loan.nextPaymentDate) {
        prevDate = addMonthsToDateStr(loan.nextPaymentDate, -1);
      }
      const interest = Math.round(loan.principal * loan.interestRate / 100 / 12);
      const principalReduction = loan.monthlyPayment - interest;
      return {
        ...loan,
        principal: Math.round(loan.principal + principalReduction),
        remainingPeriods: loan.remainingPeriods + 1,
        nextPaymentDate: prevDate,
      };
    }));
  }, [setLoans]);

  const clearLoanData = useCallback(() => {
    setLoans([]);
    setStakingItems([]);
    setBorrowingLimits({});
  }, [setLoans, setStakingItems, setBorrowingLimits]);

  const value = useMemo(() => ({
    loans, setLoans,
    stakingItems, setStakingItems,
    allLoans, allStakingItems,
    repayStakingItem, closeStakingItem, reopenStakingItem, closeLoanItem, reopenLoanItem,
    borrowingLimits, setBorrowingLimits,
    recordLoanPayment, undoLoanPayment,
    totalLoanMonthlyPayments,
    stakingBorrowInterest, stakingEarnTotal, stakingEarnIncome,
    clearLoanData,
  }), [loans, setLoans, stakingItems, setStakingItems, allLoans, allStakingItems,
      repayStakingItem, closeStakingItem, reopenStakingItem, closeLoanItem, reopenLoanItem,
      borrowingLimits, setBorrowingLimits,
      recordLoanPayment, undoLoanPayment, totalLoanMonthlyPayments,
      stakingBorrowInterest, stakingEarnTotal, stakingEarnIncome, clearLoanData]);

  return (
    <LoanContext.Provider value={value}>
      {children}
    </LoanContext.Provider>
  );
}
