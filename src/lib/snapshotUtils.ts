import type { AssetSnapshot, AssetCategory, SnapshotDetail, MarketIndexPoint } from '../types';
import { calculateHealthScore } from './healthScore';
import { localDateStr } from './dateUtils';
import type { TopStock } from './stockCalc';

interface BuildSnapshotParams {
  assets: AssetCategory[];
  combinedAssets: AssetCategory[];
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  /** 以下三個只用於計算健康分數,請傳平均每月收支(computeAverageMonthlyCashflow) */
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  snapshots: AssetSnapshot[];
  /** 細項明細(可省略:例如測試) */
  detail?: SnapshotDetail;
  /** 快照日期 YYYY-MM-DD;省略時用本機今天(伺服器排程需明確傳入台灣日期) */
  date?: string;
  /** 健康分數用(見 HealthScoreInput) */
  monthlyPrincipalRepaid?: number;
  monthlyDebtPayment?: number;
  topStock?: TopStock | null;
  /** 當天大盤指數(查不到報價時省略) */
  market?: MarketIndexPoint[];
}

export function buildSnapshot(params: BuildSnapshotParams): AssetSnapshot {
  const {
    assets, combinedAssets, totalAssets, totalLiabilities, netWorth,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, snapshots, detail, date,
    monthlyPrincipalRepaid, monthlyDebtPayment, topStock, market,
  } = params;

  const today = date ?? localDateStr();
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
    fixedAssets: fixedAmt,
    snapshots,
    monthlyPrincipalRepaid,
    monthlyDebtPayment,
    topStock,
  });

  return {
    id: `snap-${Date.now()}`,
    date: today,
    totalAssets,
    totalLiabilities,
    netWorth,
    // 資料不足時不記分數,趨勢圖才不會從沒有意義的低分開始
    ...(healthResult.missing.length === 0 ? { healthScore: healthResult.totalScore } : {}),
    liquid: liquidAmt,
    investment: investmentAmt,
    fixed: fixedAmt,
    receivable: receivableAmt,
    ...(detail ? { detail } : {}),
    ...(market?.length ? { market } : {}),
  };
}
