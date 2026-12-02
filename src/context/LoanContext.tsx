"use client";

import { createContext, useContext, ReactNode, useMemo, useCallback } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import type { LoanItem, StakingItem } from '../types';
import { addMonthsToDateStr } from '../lib/dateUtils';
import { buildDemoDataset } from '../lib/demoData';

interface LoanContextType {
  loans: LoanItem[];
  setLoans: (v: LoanItem[] | ((p: LoanItem[]) => LoanItem[])) => void;
  stakingItems: StakingItem[];
  setStakingItems: (v: StakingItem[] | ((p: StakingItem[]) => StakingItem[])) => void;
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
  const [loans, setLoans] = useSyncedState<LoanItem[]>('loans', DEFAULT_LOANS, 'app-loans-v5', EMPTY_LOANS);
  const [stakingItems, setStakingItems] = useSyncedState<StakingItem[]>('stakingItems', DEFAULT_STAKING, 'app-staking-v5', EMPTY_STAKING);
  const [borrowingLimits, setBorrowingLimits] = useSyncedState<Record<string, number>>('borrowingLimits', {}, 'app-borrowing-limits-v1');

  const borrowItems = useMemo(() => stakingItems.filter(i => (i.stakingType ?? 'borrow') === 'borrow'), [stakingItems]);
  const earnItems   = useMemo(() => stakingItems.filter(i => (i.stakingType ?? 'borrow') === 'earn'),  [stakingItems]);

  const stakingBorrowInterest    = useMemo(() => borrowItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [borrowItems]);
  const stakingEarnTotal         = useMemo(() => earnItems.reduce((s, i) => s + i.value, 0), [earnItems]);
  const stakingEarnIncome        = useMemo(() => earnItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [earnItems]);
  const totalLoanMonthlyPayments = useMemo(() => loans.reduce((s, l) => s + l.monthlyPayment, 0), [loans]);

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
    borrowingLimits, setBorrowingLimits,
    recordLoanPayment, undoLoanPayment,
    totalLoanMonthlyPayments,
    stakingBorrowInterest, stakingEarnTotal, stakingEarnIncome,
    clearLoanData,
  }), [loans, setLoans, stakingItems, setStakingItems, borrowingLimits, setBorrowingLimits,
      recordLoanPayment, undoLoanPayment, totalLoanMonthlyPayments,
      stakingBorrowInterest, stakingEarnTotal, stakingEarnIncome, clearLoanData]);

  return (
    <LoanContext.Provider value={value}>
      {children}
    </LoanContext.Provider>
  );
}
