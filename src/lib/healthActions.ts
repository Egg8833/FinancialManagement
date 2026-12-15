import {
  HEALTH_WEIGHTS, DEBT_RATIO_GOOD, INVEST_RATIO_MIN, INVEST_RATIO_MAX, STOCK_SHARE_GOOD, SAVINGS_GOOD,
  idleCash, investmentBreakdown, type HealthScoreInput, type MetricResult,
} from './healthScore';

/** 健康頁「升級行動計畫」的一項:達到該指標滿分所需的具體金額與預估加分 */
export type HealthAction = {
  key: 'liquidity' | 'debt' | 'investment' | 'concentration' | 'savings';
  label: string;
  current: string;
  target: string;
  action: string;
  amount: number;
  isMonthly: boolean;
  scoreGain: number;
  priority: '高' | '中' | '低';
  href: string;
  ctaLabel: string;
};

export type HealthActionInput = {
  /** 平均每月收入/支出/淨現金流(與健康分數同口徑) */
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  monthlyPrincipalRepaid: number;
  totalAssets: number;
  totalLiabilities: number;
  liquidAssets: number;
  investmentAssets: number;
  topStock?: HealthScoreInput['topStock'];
  /** calculateHealthScore 算出的負債指標 */
  debtMetric?: MetricResult;
};

/** 依目前財務狀況列出各指標的改善行動,依優先度(高→低)排序 */
export function buildHealthActions({
  totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, monthlyPrincipalRepaid,
  totalAssets, totalLiabilities, liquidAssets, investmentAssets, topStock, debtMetric,
}: HealthActionInput): HealthAction[] {
  const items: HealthAction[] = [];

  // Liquidity: score = toScore(months, 1, 6); target 100 = 6 months
  const liquidMonths = totalMonthlyExpense > 0 ? liquidAssets / totalMonthlyExpense : 0;
  if (liquidMonths < 6) {
    const needed = Math.max(0, 6 * totalMonthlyExpense - liquidAssets);
    // score impact: from current to 100 (fully funded)
    const currentScore = Math.max(0, Math.min(100, Math.round(((liquidMonths - 1) / 5) * 100)));
    const scoreGain = Math.round((100 - currentScore) * HEALTH_WEIGHTS.liquidity);
    items.push({
      key: 'liquidity', label: '緊急預備金',
      current: `${liquidMonths.toFixed(1)} 個月`,
      target: '6 個月',
      action: '一次性存入流動帳戶',
      amount: needed, isMonthly: false,
      scoreGain,
      priority: liquidMonths < 3 ? '高' : '中',
      href: '/', ctaLabel: '管理資產',
    });
  }

  // Debt:負債比與還款負擔各半(見 healthScore.calcDebt);這裡以負債比給出具體還款金額
  const debtRatio = totalAssets > 0 ? totalLiabilities / totalAssets : 0;
  if (debtMetric && debtMetric.score < 100) {
    const needed = Math.max(0, totalLiabilities - DEBT_RATIO_GOOD * totalAssets);
    const scoreGain = Math.round((100 - debtMetric.score) * HEALTH_WEIGHTS.debt);
    items.push({
      key: 'debt', label: '負債狀況',
      current: `負債比 ${(debtRatio * 100).toFixed(1)}%`,
      target: debtMetric.benchmark,
      action: needed > 0 ? '還清部分債務' : '降低每月還款負擔',
      amount: needed, isMonthly: false,
      scoreGain,
      priority: debtMetric.score < 40 ? '高' : '中',
      href: '/debt', ctaLabel: '管理負債',
    });
  }

  // Investment:占比與單一個股兩個面向取較低分(見 healthScore.investmentBreakdown);
  // 只修好其中一項、仍被另一項卡住而不會加分時,先不列出那一項
  const inv = investmentBreakdown({ totalAssets, investmentAssets, topStock });
  const investGain = (after: number) => (after - inv.score) * HEALTH_WEIGHTS.investment;
  if (topStock && inv.stockShare > STOCK_SHARE_GOOD && inv.ratioScore > inv.score) {
    items.push({
      key: 'concentration', label: '單一個股集中',
      current: `${topStock.name}占投資 ${(inv.stockShare * 100).toFixed(0)}%`,
      target: `≤ ${STOCK_SHARE_GOOD * 100}%`,
      action: '分散到其他標的',
      amount: topStock.valueTWD - STOCK_SHARE_GOOD * investmentAssets, isMonthly: false,
      scoreGain: Math.round(investGain(inv.ratioScore)),
      priority: inv.stockShare >= 0.5 ? '中' : '低',
      href: '/stocks', ctaLabel: '管理投資',
    });
  }
  if (inv.ratio > INVEST_RATIO_MAX && inv.stockScore > inv.score) {
    items.push({
      key: 'investment', label: '投資配置',
      current: `占總資產 ${(inv.ratio * 100).toFixed(1)}%`,
      target: `≤ ${INVEST_RATIO_MAX * 100}%`,
      action: '移到現金或穩定資產',
      amount: investmentAssets - INVEST_RATIO_MAX * totalAssets, isMonthly: false,
      scoreGain: Math.round(investGain(inv.stockScore)),
      priority: '低',
      href: '/', ctaLabel: '管理資產',
    });
  }
  if (inv.ratio < INVEST_RATIO_MIN && inv.stockScore > inv.score) {
    const needed = Math.max(0, INVEST_RATIO_MIN * totalAssets - investmentAssets);
    items.push({
      key: 'investment', label: '投資配置',
      current: `占總資產 ${(inv.ratio * 100).toFixed(1)}%`,
      target: `≥ ${INVEST_RATIO_MIN * 100}%`,
      // 閒置現金(扣掉預備金)不夠補足差額時,不能叫人把沒有的現金轉去投資
      action: idleCash({ liquidAssets, totalMonthlyExpense }) >= needed ? '將閒置現金轉入投資' : '逐步增加投資，還差',
      amount: needed, isMonthly: false,
      scoreGain: Math.round(investGain(inv.stockScore)),
      priority: inv.ratio < 0.15 ? '中' : '低',
      href: '/stocks', ctaLabel: '管理投資',
    });
  }

  // Savings: score = toScore(rate, 0, 0.3); target ≥ 30%
  // 與計分一致:還貸款本金算儲蓄
  const saved = monthlyNetCashFlow + monthlyPrincipalRepaid;
  const savingsRate = totalMonthlyIncome > 0 ? saved / totalMonthlyIncome : 0;
  if (savingsRate < SAVINGS_GOOD) {
    const needed = Math.max(0, SAVINGS_GOOD * totalMonthlyIncome - saved);
    const currentScore = Math.max(0, Math.min(100, Math.round((savingsRate / 0.3) * 100)));
    const scoreGain = Math.round((100 - currentScore) * HEALTH_WEIGHTS.savings);
    items.push({
      key: 'savings', label: '儲蓄率',
      current: `${(savingsRate * 100).toFixed(1)}%`,
      target: '≥ 30%',
      action: '每月增加儲蓄 / 減少支出',
      amount: needed, isMonthly: true,
      scoreGain,
      priority: savingsRate < 0 ? '高' : saved < 0.1 * totalMonthlyIncome ? '中' : '低',
      href: '/cashflow', ctaLabel: '管理收支',
    });
  }

  return items.sort((a, b) => {
    const ord = { '高': 0, '中': 1, '低': 2 };
    return ord[a.priority] - ord[b.priority];
  });
}
