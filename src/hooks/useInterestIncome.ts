"use client";

import { useLoanContext } from '../context/LoanContext';
import { useAssetContext } from '../context/AssetContext';

/**
 * 每月利息收入:資產項目的年利率利息 + 尚未搬移的舊版「生息資產」(staking earn)。
 * 收支頁、首頁摘要、年度回顧都用這個,數字才會一致。
 */
export function useInterestIncome(): number {
  const { stakingEarnIncome } = useLoanContext();
  const { monthlyAssetInterest } = useAssetContext();
  return stakingEarnIncome + monthlyAssetInterest;
}
