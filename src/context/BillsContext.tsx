"use client";

import { createContext, useContext, ReactNode, useMemo, useCallback } from 'react';
import { useSyncedState } from '../hooks/useSyncedState';
import type { CreditCard, InsurancePolicy } from '../types';

/** 信用卡帳單與保單(皆為 app_state 鍵值,登入時雲端同步) */
interface BillsContextType {
  creditCards: CreditCard[];
  setCreditCards: (v: CreditCard[] | ((p: CreditCard[]) => CreditCard[])) => void;
  insurancePolicies: InsurancePolicy[];
  setInsurancePolicies: (v: InsurancePolicy[] | ((p: InsurancePolicy[]) => InsurancePolicy[])) => void;
  /** 信用卡繳款與保費繳費 Email 提醒(伺服器每日排程寄送) */
  billReminder: boolean;
  setBillReminder: (v: boolean) => void;
  clearBillsData: () => void;
}

const BillsContext = createContext<BillsContextType | undefined>(undefined);

export function useBillsContext() {
  const ctx = useContext(BillsContext);
  if (!ctx) throw new Error('useBillsContext must be used within a BillsProvider');
  return ctx;
}

const EMPTY_CARDS: CreditCard[] = [];
const EMPTY_POLICIES: InsurancePolicy[] = [];

export function BillsProvider({ children }: { children: ReactNode }) {
  const [creditCards, setCreditCards] = useSyncedState<CreditCard[]>('creditCards', EMPTY_CARDS, 'app-credit-cards-v1');
  const [insurancePolicies, setInsurancePolicies] = useSyncedState<InsurancePolicy[]>('insurancePolicies', EMPTY_POLICIES, 'app-insurance-v1');
  const [billReminder, setBillReminder] = useSyncedState<boolean>('billReminder', false, 'app-bill-reminder-v1');

  const clearBillsData = useCallback(() => {
    setCreditCards([]);
    setInsurancePolicies([]);
  }, [setCreditCards, setInsurancePolicies]);

  const value = useMemo(() => ({
    creditCards, setCreditCards, insurancePolicies, setInsurancePolicies, billReminder, setBillReminder, clearBillsData,
  }), [creditCards, setCreditCards, insurancePolicies, setInsurancePolicies, billReminder, setBillReminder, clearBillsData]);

  return <BillsContext.Provider value={value}>{children}</BillsContext.Provider>;
}
