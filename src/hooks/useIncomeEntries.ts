"use client";

import { useMemo } from 'react';
import { useCashFlowContext } from '../context/CashFlowContext';
import { useStockContext } from '../context/StockContext';
import { useSettingsContext } from '../context/SettingsContext';
import { withDividendIncome } from '../lib/dividendIncome';
import type { AnnualEntry } from '../types';

/** 一次性收支項目 + 股票頁自動算出的股利收入(收支頁、年度追蹤、年度回顧共用) */
export function useIncomeEntries(): AnnualEntry[] {
  const { annualEntries } = useCashFlowContext();
  const { dividendRecords } = useStockContext();
  const { usdToTwd } = useSettingsContext();
  return useMemo(
    () => withDividendIncome(annualEntries, dividendRecords, usdToTwd),
    [annualEntries, dividendRecords, usdToTwd],
  );
}
