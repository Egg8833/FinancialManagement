import { CONCENTRATION_PCT } from './brokerageSummary';
import type { TopStock } from './stockCalc';

type Snapshot = { netWorth: number; date?: string };

export type HealthScoreInput = {
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  totalAssets: number;
  totalLiabilities: number;
  liquidAssets: number;
  investmentAssets: number;
  /** 固定資產(自用房、車);投資占比只看金融資產,房子不該讓人被判「投資太少」。省略視為 0 */
  fixedAssets?: number;
  snapshots: Snapshot[];
  /** 每月還款中的本金部分(算回儲蓄);省略視為 0 */
  monthlyPrincipalRepaid?: number;
  /** 每月債務支出(貸款月付 + 質押利息),用於還款負擔率;省略時負債只看負債比 */
  monthlyDebtPayment?: number;
  /** 市值最大的單一個股(largestSingleStock);沒有個股時為 null,省略時不評集中度 */
  topStock?: TopStock | null;
  /** 每月支出項目筆數(含貸款);省略時不檢查。太少時(只填 1、2 筆)分數會虛高,先不給分 */
  expenseItemCount?: number;
};

/** 支出至少要填這麼多筆,儲蓄率才有參考價值 */
export const MIN_EXPENSE_ITEMS = 3;

export type MetricResult = {
  key: string;
  label: string;
  score: number;
  rawValue: number;
  benchmark: string;
  advice: string;
  /** 「當前」數值後面的補充說明 */
  detail?: string;
};

export type HealthScoreResult = {
  totalScore: number;
  grade: '優秀' | '良好' | '普通' | '警示' | '危險';
  metrics: MetricResult[];
  /** 評分還缺的資料;不是空陣列時分數沒有意義,畫面應改為引導填寫 */
  missing: string[];
};

function clamp(v: number): number {
  return Math.max(0, Math.min(100, v));
}

function toScore(value: number, zeroBound: number, hundredBound: number): number {
  if (hundredBound === zeroBound) return value >= hundredBound ? 100 : 0;
  return clamp(Math.round(((value - zeroBound) / (hundredBound - zeroBound)) * 100));
}

// 儲蓄率與「月結餘 / 月收入」是同一件事,只計一次(舊版另有 cashflow 指標,已併入儲蓄率)
export const HEALTH_WEIGHTS = {
  savings: 0.35,
  liquidity: 0.20,
  debt: 0.25,
  investment: 0.15,
  growth: 0.05,
} as const;
const WEIGHTS: Record<string, number> = HEALTH_WEIGHTS;

/** 儲蓄率:至少 20%,30% 以上為佳(滿分) */
export const SAVINGS_MIN = 0.2;
export const SAVINGS_GOOD = 0.3;

function calcSavings(input: HealthScoreInput): MetricResult {
  // 月結餘 + 還本金:還貸款本金是把負債變少,等同存錢(收支頁仍把它算成支出,因為現金確實付出去了)
  const saved = input.monthlyNetCashFlow + (input.monthlyPrincipalRepaid ?? 0);
  const rate = input.totalMonthlyIncome > 0 ? saved / input.totalMonthlyIncome : 0;
  const score = toScore(rate, 0, SAVINGS_GOOD);
  return {
    key: 'savings', label: '儲蓄率', score, rawValue: rate,
    benchmark: `至少 20%，30% 以上為佳${input.monthlyPrincipalRepaid ? '（含貸款還本）' : ''}`,
    advice: saved < 0
      ? '每月入不敷出，需立即檢視支出結構'
      : score < 60 ? '建議減少非必要支出或增加收入，先以儲蓄率 20% 為目標' : '',
  };
}

function calcLiquidity(input: HealthScoreInput): MetricResult {
  const months = input.totalMonthlyExpense > 0 ? input.liquidAssets / input.totalMonthlyExpense : 0;
  const score = toScore(months, 1, 6);
  return {
    key: 'liquidity', label: '緊急預備金', score, rawValue: months,
    benchmark: '至少 3 個月支出，6 個月為佳',
    advice: score < 60 ? `流動資金可支撐 ${months.toFixed(1)} 個月，建議增至 6 個月` : '',
  };
}

/** 負債比(負債 / 資產):≤ 30% 滿分、≥ 90% 0 分(剛買房的人負債比本來就高,不宜過嚴) */
export const DEBT_RATIO_GOOD = 0.3;
export const DEBT_RATIO_BAD = 0.9;
/** 還款負擔率(每月債務支出 / 月收入):≤ 20% 滿分、≥ 50% 0 分 */
export const DSR_GOOD = 0.2;
export const DSR_BAD = 0.5;

/** 還款負擔率;沒有收入或沒提供每月債務支出時回 null */
export function debtServiceRatio(input: Pick<HealthScoreInput, 'monthlyDebtPayment' | 'totalMonthlyIncome'>): number | null {
  if (input.monthlyDebtPayment === undefined || !(input.totalMonthlyIncome > 0)) return null;
  return input.monthlyDebtPayment / input.totalMonthlyIncome;
}

function calcDebt(input: HealthScoreInput): MetricResult {
  const ratio = input.totalAssets > 0 ? input.totalLiabilities / input.totalAssets : 0;
  const ratioScore = toScore(ratio, DEBT_RATIO_BAD, DEBT_RATIO_GOOD);
  // 負債比與還款負擔各半:有房貸但月付占收入合理的人不會被過度扣分
  const dsr = debtServiceRatio(input);
  const score = dsr === null ? ratioScore : Math.round((ratioScore + toScore(dsr, DSR_BAD, DSR_GOOD)) / 2);
  const parts: string[] = [];
  if (ratioScore < 60) parts.push(`負債佔資產 ${(ratio * 100).toFixed(1)}%`);
  if (dsr !== null && dsr > DSR_GOOD) parts.push(`每月還款佔收入 ${(dsr * 100).toFixed(0)}%`);
  return {
    key: 'debt', label: '負債狀況', score, rawValue: ratio,
    benchmark: `負債比 ≤ ${DEBT_RATIO_GOOD * 100}%、月還款 ≤ 收入 ${DSR_GOOD * 100}%`,
    advice: score < 60 && parts.length ? `${parts.join('，')}，建議優先還清高利率債務` : '',
  };
}

/** 留足 6 個月預備金之後,還能動用的流動資金 */
export function idleCash(input: Pick<HealthScoreInput, 'liquidAssets' | 'totalMonthlyExpense'>): number {
  return Math.max(0, input.liquidAssets - 6 * input.totalMonthlyExpense);
}

/** 金融資產 = 總資產扣掉固定資產(自用房、車),投資占比的分母 */
export function financialAssetsOf({ totalAssets, fixedAssets }: Pick<HealthScoreInput, 'totalAssets' | 'fixedAssets'>): number {
  return Math.max(0, totalAssets - (fixedAssets ?? 0));
}

/** 投資占金融資產(不含房、車):40%~80% 滿分;低於 40% 依比例遞減,高於 80% 開始扣,100% 剩 50 分 */
export const INVEST_RATIO_MIN = 0.4;
export const INVEST_RATIO_MAX = 0.8;
const INVEST_RATIO_ZERO = 1.2;
/** 單一個股占投資:≤ 30% 滿分(與股票頁的集中警示相同)、≥ 80% 0 分 */
export const STOCK_SHARE_GOOD = CONCENTRATION_PCT / 100;
export const STOCK_SHARE_BAD = 0.8;

/** 投資配置的兩個面向;總分取較低者,兩個問題同時存在時不重複扣 */
export function investmentBreakdown(
  { totalAssets, fixedAssets, investmentAssets, topStock }: Pick<HealthScoreInput, 'totalAssets' | 'fixedAssets' | 'investmentAssets' | 'topStock'>,
) {
  const financialAssets = financialAssetsOf({ totalAssets, fixedAssets });
  const ratio = financialAssets > 0 ? investmentAssets / financialAssets : 0;
  const ratioScore = ratio > INVEST_RATIO_MAX
    ? toScore(ratio, INVEST_RATIO_ZERO, INVEST_RATIO_MAX)
    : toScore(ratio, 0, INVEST_RATIO_MIN);
  const stockShare = topStock && investmentAssets > 0 ? topStock.valueTWD / investmentAssets : 0;
  const stockScore = toScore(stockShare, STOCK_SHARE_BAD, STOCK_SHARE_GOOD);
  return { ratio, ratioScore, stockShare, stockScore, score: Math.min(ratioScore, stockScore), financialAssets };
}

const pct0 = (v: number) => `${(v * 100).toFixed(0)}%`;

function calcInvestment(input: HealthScoreInput): MetricResult {
  const { ratio, stockShare, score } = investmentBreakdown(input);
  const advice: string[] = [];
  if (stockShare > STOCK_SHARE_GOOD) {
    advice.push(`${input.topStock!.name}占投資 ${pct0(stockShare)}，一檔大跌就會影響整體資產，建議分散到 ${pct0(STOCK_SHARE_GOOD)} 以內`);
  }
  if (ratio > INVEST_RATIO_MAX) {
    advice.push(`投資占金融資產 ${pct0(ratio)}，建議保留一部分現金或較穩定的資產`);
  } else if (toScore(ratio, 0, INVEST_RATIO_MIN) < 60) {
    advice.push(idleCash(input) > 0
      ? '可將閒置現金配置至長期投資，提升資產增值效率'
      : '先留足 6 個月預備金，再從每月結餘逐步增加長期投資');
  }
  return {
    key: 'investment', label: '投資配置', score, rawValue: ratio,
    benchmark: `占金融資產 ${pct0(INVEST_RATIO_MIN)}～${pct0(INVEST_RATIO_MAX)}、單一個股 ≤ ${pct0(STOCK_SHARE_GOOD)}`,
    advice: advice.join('；'),
    ...(stockShare > 0 ? { detail: `最大個股占投資 ${pct0(stockShare)}` } : {}),
  };
}

/**
 * 每月最後一筆快照(依日期排序);沒有日期的舊資料維持原順序。
 * 快照是每天自動記錄的,直接取最後 3 筆只會比到最近 3 天。
 */
export function monthEndSnapshots<T extends Snapshot>(snapshots: T[]): T[] {
  if (!snapshots.every(s => s.date)) return snapshots;
  const byMonth = new Map<string, T>();
  for (const s of [...snapshots].sort((a, b) => a.date!.localeCompare(b.date!))) byMonth.set(s.date!.slice(0, 7), s);
  return [...byMonth.values()];
}

function calcGrowth(input: HealthScoreInput): MetricResult {
  const recent = monthEndSnapshots(input.snapshots).slice(-3);
  let score = 50;
  let advice = '每月紀錄累積兩個月以上後開始評分，目前先以中間值計算';
  if (recent.length >= 2) {
    const allUp = recent.every((s, i) => i === 0 || s.netWorth > recent[i - 1].netWorth);
    const allDown = recent.every((s, i) => i === 0 || s.netWorth < recent[i - 1].netWorth);
    if (allUp) score = 100;
    else if (allDown) score = 0;
    advice = allUp ? '' : allDown
      ? '近期淨資產呈下降趨勢，建議檢視資產與負債變化'
      : '近幾個月淨資產沒有持續上升，可到總覽查看每月變化';
  }
  return {
    key: 'growth', label: '淨資產成長趨勢', score, rawValue: recent.length,
    benchmark: '近 3 個月持續上升',
    advice,
  };
}

function toGrade(score: number): HealthScoreResult['grade'] {
  if (score >= 90) return '優秀';
  if (score >= 75) return '良好';
  if (score >= 60) return '普通';
  if (score >= 40) return '警示';
  return '危險';
}

/** 評分規則最近一次調整(投資占比改看金融資產,不含房、車)的日期;之前記錄的分數不重算 */
const RULES_CHANGED_ON = '2026-12-16';

/** 依日期排序的分數紀錄是否橫跨規則調整日(前後分數不能直接比較) */
export function spansRuleChange(dates: string[]): boolean {
  return dates.length > 1 && dates[0] < RULES_CHANGED_ON && dates[dates.length - 1] >= RULES_CHANGED_ON;
}

export function calculateHealthScore(input: HealthScoreInput): HealthScoreResult {
  const metrics = [
    calcSavings(input),
    calcLiquidity(input),
    calcDebt(input),
    calcInvestment(input),
    calcGrowth(input),
  ];
  const totalScore = Math.round(
    metrics.reduce((sum, m) => sum + m.score * WEIGHTS[m.key], 0)
  );
  const missing = [
    input.totalAssets > 0 ? '' : '資產',
    input.totalMonthlyIncome > 0 ? '' : '每月收入',
    input.totalMonthlyExpense > 0 ? '' : '每月支出',
    input.totalMonthlyExpense > 0 && input.expenseItemCount !== undefined && input.expenseItemCount < MIN_EXPENSE_ITEMS
      ? '更多支出項目' : '',
  ].filter(Boolean);
  return { totalScore, grade: toGrade(totalScore), metrics, missing };
}
