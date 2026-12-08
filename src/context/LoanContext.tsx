"use client";

import { createContext, useContext, ReactNode, useMemo, useCallback } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import type { LoanItem, PledgeItem } from '../types';
import { addMonthsToDateStr } from '../lib/dateUtils';
import { buildDemoDataset } from '../lib/demoData';
import { closeLoan, closePledge, isActive, reopenLoan, reopenPledge, repayPledge } from '../lib/debtRepayment';
import { dropLegacyEarn } from '../lib/pledge';
import { totalMonthlyLoanPayments } from '../lib/loanUtils';

interface LoanContextType {
  /** 進行中的信貸(不含已還清);目前負債、每月還款都以此計算 */
  loans: LoanItem[];
  /** 寫入作用於完整清單(含已還清) */
  setLoans: (v: LoanItem[] | ((p: LoanItem[]) => LoanItem[])) => void;
  /** 進行中的質押借款(不含已還清) */
  pledgeItems: PledgeItem[];
  setPledgeItems: (v: PledgeItem[] | ((p: PledgeItem[]) => PledgeItem[])) => void;
  /** 含已還清:備份匯出、已還清清單、年度借款成本用 */
  allLoans: LoanItem[];
  allPledgeItems: PledgeItem[];
  repayPledgeItem: (id: string, date: string, amount: number) => void;
  closePledgeItem: (id: string, date: string) => void;
  reopenPledgeItem: (id: string) => void;
  closeLoanItem: (id: string, date: string) => void;
  reopenLoanItem: (id: string) => void;
  borrowingLimits: Record<string, number>;
  setBorrowingLimits: (v: Record<string, number> | ((p: Record<string, number>) => Record<string, number>)) => void;
  recordLoanPayment: (id: string) => void;
  undoLoanPayment: (id: string) => void;
  totalLoanMonthlyPayments: number;
  pledgeMonthlyInterest: number;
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
const DEFAULT_PLEDGES: PledgeItem[] = DEMO.pledges;
const EMPTY_LOANS: LoanItem[] = [];
const EMPTY_PLEDGES: PledgeItem[] = [];

export function LoanProvider({ children }: { children: ReactNode }) {
  const [allLoans, setLoans] = useSyncedState<LoanItem[]>('loans', DEFAULT_LOANS, 'app-loans-v5', EMPTY_LOANS);
  // 儲存鍵名沿用舊名 stakingItems / app-staking-v5(改名會讓既有資料讀不到)
  const [rawPledgeItems, setPledgeItems] = useSyncedState<PledgeItem[]>('stakingItems', DEFAULT_PLEDGES, 'app-staking-v5', EMPTY_PLEDGES);
  const allPledgeItems = useMemo(() => dropLegacyEarn(rawPledgeItems), [rawPledgeItems]);
  // 已還清的保留在完整清單中(年度利息計算用),其餘計算只看進行中的
  const loans = useMemo(() => allLoans.filter(isActive), [allLoans]);
  const pledgeItems = useMemo(() => allPledgeItems.filter(isActive), [allPledgeItems]);

  const updatePledge = useCallback((id: string, f: (s: PledgeItem) => PledgeItem) =>
    setPledgeItems(prev => prev.map(s => (s.id === id ? f(s) : s))), [setPledgeItems]);
  const updateLoan = useCallback((id: string, f: (l: LoanItem) => LoanItem) =>
    setLoans(prev => prev.map(l => (l.id === id ? f(l) : l))), [setLoans]);
  const repayPledgeItem = useCallback((id: string, date: string, amount: number) =>
    updatePledge(id, s => repayPledge(s, date, amount)), [updatePledge]);
  const closePledgeItem = useCallback((id: string, date: string) =>
    updatePledge(id, s => closePledge(s, date)), [updatePledge]);
  const reopenPledgeItem = useCallback((id: string) => updatePledge(id, reopenPledge), [updatePledge]);
  const closeLoanItem = useCallback((id: string, date: string) =>
    updateLoan(id, l => closeLoan(l, date)), [updateLoan]);
  const reopenLoanItem = useCallback((id: string) => updateLoan(id, reopenLoan), [updateLoan]);
  const [borrowingLimits, setBorrowingLimits] = useSyncedState<Record<string, number>>('borrowingLimits', {}, 'app-borrowing-limits-v1');

  const pledgeMonthlyInterest    = useMemo(() => pledgeItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0), [pledgeItems]);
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
    setPledgeItems([]);
    setBorrowingLimits({});
  }, [setLoans, setPledgeItems, setBorrowingLimits]);

  const value = useMemo(() => ({
    loans, setLoans,
    pledgeItems, setPledgeItems,
    allLoans, allPledgeItems,
    repayPledgeItem, closePledgeItem, reopenPledgeItem, closeLoanItem, reopenLoanItem,
    borrowingLimits, setBorrowingLimits,
    recordLoanPayment, undoLoanPayment,
    totalLoanMonthlyPayments,
    pledgeMonthlyInterest,
    clearLoanData,
  }), [loans, setLoans, pledgeItems, setPledgeItems, allLoans, allPledgeItems,
      repayPledgeItem, closePledgeItem, reopenPledgeItem, closeLoanItem, reopenLoanItem,
      borrowingLimits, setBorrowingLimits,
      recordLoanPayment, undoLoanPayment, totalLoanMonthlyPayments,
      pledgeMonthlyInterest, clearLoanData]);

  return (
    <LoanContext.Provider value={value}>
      {children}
    </LoanContext.Provider>
  );
}
