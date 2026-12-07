"use client";

import { useMemo } from 'react';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useLoanContext } from '../context/LoanContext';
import { useBillsContext } from '../context/BillsContext';
import { useIncomeEntries } from './useIncomeEntries';
import { useInterestIncome } from './useInterestIncome';
import { premiumsInMonth, annualPremium, isPaidUp } from '../lib/insurance';
import { localDateStr } from '../lib/dateUtils';
import type { CashflowSources } from '../lib/cashflowCalc';

/**
 * 計算收支需要的所有資料(固定收支、一次性與股利、存款利息、貸款、質押利息、保費)。
 * 搭配 computeMonthCashflow(sources, 'YYYY-MM') 使用;收支頁、首頁、年度回顧共用。
 */
export function useCashflowSources(): CashflowSources {
  const { monthlyRecords, cashflowTemplate } = useCashFlowContext();
  const { stakingBorrowInterest, totalLoanMonthlyPayments } = useLoanContext();
  const { insurancePolicies } = useBillsContext();
  const entries = useIncomeEntries();
  const interestIncome = useInterestIncome();
  return useMemo(() => ({
    monthlyRecords,
    template: cashflowTemplate,
    entries,
    interestIncome,
    borrowInterest: stakingBorrowInterest,
    loanPayments: totalLoanMonthlyPayments,
    premiumsForMonth: (key: string) => premiumsInMonth(insurancePolicies, key),
    annualPremiums: insurancePolicies
      .filter(p => !isPaidUp(p, localDateStr()))
      .reduce((s, p) => s + annualPremium(p), 0),
  }), [monthlyRecords, cashflowTemplate, entries, interestIncome, stakingBorrowInterest, totalLoanMonthlyPayments, insurancePolicies]);
}
