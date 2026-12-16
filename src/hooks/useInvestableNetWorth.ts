"use client";

import { useMemo } from 'react';
import { useAssetContext } from '../context/AssetContext';
import { useLoanContext } from '../context/LoanContext';
import { investableNetWorth } from '../lib/fireCalc';

/** FIRE 試算預設帶入的可投資淨資產(不含自用房、車;分期貸款月付已在支出裡) */
export function useInvestableNetWorth(): number {
  const { assets, totalAssets, totalLiabilities } = useAssetContext();
  const { loans } = useLoanContext();
  return useMemo(() => investableNetWorth({
    totalAssets,
    fixedAssets: assets.find(c => c.id === 'fixed')?.items.reduce((s, i) => s + i.amount, 0) ?? 0,
    totalLiabilities,
    installmentPrincipal: loans.filter(l => l.loanType === 'installment').reduce((s, l) => s + l.principal, 0),
  }), [assets, totalAssets, totalLiabilities, loans]);
}
