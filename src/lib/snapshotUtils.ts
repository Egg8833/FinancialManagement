import type { AssetSnapshot, AssetCategory, SnapshotDetail } from '../types';
import { calculateHealthScore } from './healthScore';
import { localDateStr } from './dateUtils';

interface BuildSnapshotParams {
  assets: AssetCategory[];
  combinedAssets: AssetCategory[];
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  snapshots: AssetSnapshot[];
  /** 細項明細(可省略:例如測試或伺服器端) */
  detail?: SnapshotDetail;
}

export function buildSnapshot(params: BuildSnapshotParams): AssetSnapshot {
  const {
    assets, combinedAssets, totalAssets, totalLiabilities, netWorth,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots, detail,
  } = params;

  const today = localDateStr();
  const liquidAmt     = assets.find(c => c.id === 'liquid')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
  const investmentAmt = combinedAssets.find(c => c.id === 'investment')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
  const fixedAmt      = assets.find(c => c.id === 'fixed')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
  const receivableAmt = assets.find(c => c.id === 'receivable')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;

  const healthResult = calculateHealthScore({
    totalMonthlyIncome,
    totalMonthlyExpense,
    monthlyNetCashFlow,
    totalAssets,
    totalLiabilities,
    liquidAssets: liquidAmt,
    investmentAssets: investmentAmt,
    snapshots,
  });

  return {
    id: `snap-${Date.now()}`,
    date: today,
    totalAssets,
    totalLiabilities,
    netWorth,
    healthScore: healthResult.totalScore,
    liquid: liquidAmt,
    investment: investmentAmt,
    fixed: fixedAmt,
    receivable: receivableAmt,
    ...(detail ? { detail } : {}),
  };
}
