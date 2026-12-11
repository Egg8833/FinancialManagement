"use client";

import { useMemo } from 'react';
import { useStickyState } from './useStickyState';
import { useInterestIncome } from './useInterestIncome';
import { useStockContext } from '../context/StockContext';
import { useLoanContext } from '../context/LoanContext';
import { useBillsContext } from '../context/BillsContext';
import { domesticDividends } from '../lib/dividendTax';
import { premiumsByMonth } from '../lib/insurance';
import { annualDebtCost } from '../lib/annualDebtCost';
import { localDateStr } from '../lib/dateUtils';
import { estimateIncomeTax, looksLikeMortgage } from '../lib/incomeTax';

/** 使用者填的報稅資料(只存在這台裝置;年度回顧的報稅小幫手與股利分頁共用) */
export interface TaxProfile {
  married: boolean;
  dependents: string;
  /** 受扶養親屬中的未成年子女人數 */
  minorChildren: string;
  /** 年滿 70 歲人數(本人、配偶、受扶養的父母或祖父母) */
  seniors: string;
  salary: string;
  spouseSalary: string;
  otherItemized: string;
  /** 勾選為自用住宅房貸的貸款 id;null 表示還沒勾過(預設勾名稱像房貸的) */
  mortgageIds: string[] | null;
  /** 各年度自填的存款利息(覆蓋估算值),key 為年份 */
  interestOverride: Record<string, string>;
}

const EMPTY: TaxProfile = {
  married: false, dependents: '0', minorChildren: '0', seniors: '0', salary: '', spouseSalary: '', otherItemized: '',
  mortgageIds: null, interestOverride: {},
};

export interface TaxLoan { id: string; name: string; interest: number }

/**
 * 某年度的綜所稅粗估:股利、保費、貸款利息、存款利息由網站資料帶入,薪資等由使用者填。
 * 存款利息預設以目前存款與年利率估算,可依扣繳憑單自填覆蓋。
 */
export function useTaxEstimate(year: number) {
  const [stored, setStored] = useStickyState<TaxProfile>(EMPTY, 'compass-tax-helper-v1');
  // 舊版存檔沒有 interestOverride 等欄位:補上預設值
  const profile: TaxProfile = { ...EMPTY, ...stored, interestOverride: stored.interestOverride ?? {} };
  const update = <K extends keyof TaxProfile>(k: K, v: TaxProfile[K]) =>
    setStored(prev => ({ ...EMPTY, ...prev, [k]: v }));

  const { dividendRecords } = useStockContext();
  const { allPledgeItems, allLoans } = useLoanContext();
  const { insurancePolicies } = useBillsContext();
  const monthlyInterest = useInterestIncome();

  const data = useMemo(() => {
    const today = localDateStr();
    const debt = annualDebtCost(allPledgeItems, allLoans, year, today);
    return {
      dividends: domesticDividends(dividendRecords, year),
      interestEstimate: Math.round(monthlyInterest * 12),
      insurancePremiums: premiumsByMonth(insurancePolicies, year).reduce((s, v) => s + v, 0),
      loans: debt.loans
        .filter(l => l.interest > 0)
        .map((l): TaxLoan => ({ id: l.id, name: l.name, interest: Math.round(l.interest) })),
    };
  }, [dividendRecords, allPledgeItems, allLoans, insurancePolicies, monthlyInterest, year]);

  const mortgageIds = profile.mortgageIds ?? data.loans.filter(l => looksLikeMortgage(l.name)).map(l => l.id);
  const mortgageInterest = data.loans.filter(l => mortgageIds.includes(l.id)).reduce((s, l) => s + l.interest, 0);
  const overrideText = profile.interestOverride[String(year)] ?? '';
  const interestIsOverride = overrideText !== '';
  const interestIncome = interestIsOverride ? Number(overrideText) || 0 : data.interestEstimate;
  const hasSalary = Number(profile.salary) > 0;

  const result = useMemo(() => estimateIncomeTax({
    salary: Number(profile.salary) || 0,
    spouseSalary: Number(profile.spouseSalary) || 0,
    married: profile.married,
    dependents: Number(profile.dependents) || 0,
    minorChildren: Number(profile.minorChildren) || 0,
    seniors: Number(profile.seniors) || 0,
    interestIncome, dividends: data.dividends, insurancePremiums: data.insurancePremiums, mortgageInterest,
    otherItemized: Number(profile.otherItemized) || 0,
  }, year), [profile.salary, profile.spouseSalary, profile.married, profile.dependents, profile.minorChildren, profile.seniors, profile.otherItemized,
      interestIncome, data, mortgageInterest, year]);

  const setInterestOverride = (text: string) =>
    update('interestOverride', { ...profile.interestOverride, [String(year)]: text.replace(/[^0-9]/g, '') });

  return {
    profile, update, data, mortgageIds, mortgageInterest,
    interestIncome, interestIsOverride, setInterestOverride, hasSalary, result,
  };
}
