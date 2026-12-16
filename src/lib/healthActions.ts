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
  /** 建議的先後順序(數字小的先做):止血 → 基本預備金 → 還債 → 補滿預備金 → 提高儲蓄 → 調整投資 */
  order: number;
  /** 為什麼排在這一步 */
  reason: string;
};

/** 行動的先後順序;同一順序內依優先度 */
const ORDER = {
  negativeSavings: 0, basicLiquidity: 1, debt: 2, fullLiquidity: 3, savings: 4, investment: 5,
} as const;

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
  /** 固定資產(自用房、車),投資占比的分母要扣掉 */
  fixedAssets?: number;
  topStock?: HealthScoreInput['topStock'];
  /** calculateHealthScore 算出的負債指標 */
  debtMetric?: MetricResult;
};

/** 依目前財務狀況列出各指標的改善行動,依建議先後順序排列(同一步再依優先度) */
export function buildHealthActions({
  totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow, monthlyPrincipalRepaid,
  totalAssets, totalLiabilities, liquidAssets, investmentAssets, fixedAssets, topStock, debtMetric,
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
      order: liquidMonths < 3 ? ORDER.basicLiquidity : ORDER.fullLiquidity,
      reason: liquidMonths < 3
        ? '先存到至少 3 個月生活費，遇到失業、生病才不必借錢或賣投資。'
        : '基本預備金已有，債務處理好後再補到 6 個月更安心。',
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
      order: ORDER.debt,
      reason: '還債的報酬就是省下的利息，而且沒有風險；先處理利率最高的那筆，再談增加投資。',
    });
  }

  // Investment:占比與單一個股兩個面向取較低分(見 healthScore.investmentBreakdown);
  // 只修好其中一項、仍被另一項卡住而不會加分時,先不列出那一項
  const inv = investmentBreakdown({ totalAssets, fixedAssets, investmentAssets, topStock });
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
      order: ORDER.investment,
      reason: '基礎穩了再調整投資；單一個股太集中，一家公司出事影響很大。',
    });
  }
  if (inv.ratio > INVEST_RATIO_MAX && inv.stockScore > inv.score) {
    items.push({
      key: 'investment', label: '投資配置',
      current: `占金融資產 ${(inv.ratio * 100).toFixed(1)}%`,
      target: `≤ ${INVEST_RATIO_MAX * 100}%`,
      action: '移到現金或穩定資產',
      amount: investmentAssets - INVEST_RATIO_MAX * inv.financialAssets, isMonthly: false,
      scoreGain: Math.round(investGain(inv.stockScore)),
      priority: '低',
      href: '/', ctaLabel: '管理資產',
      order: ORDER.investment,
      reason: '投資占比過高時，市場大跌會讓資產一次縮水太多。',
    });
  }
  if (inv.ratio < INVEST_RATIO_MIN && inv.stockScore > inv.score) {
    const needed = Math.max(0, INVEST_RATIO_MIN * inv.financialAssets - investmentAssets);
    items.push({
      key: 'investment', label: '投資配置',
      current: `占金融資產 ${(inv.ratio * 100).toFixed(1)}%`,
      target: `≥ ${INVEST_RATIO_MIN * 100}%`,
      // 閒置現金(扣掉預備金)不夠補足差額時,不能叫人把沒有的現金轉去投資
      action: idleCash({ liquidAssets, totalMonthlyExpense }) >= needed ? '將閒置現金轉入投資' : '逐步增加投資，還差',
      amount: needed, isMonthly: false,
      scoreGain: Math.round(investGain(inv.stockScore)),
      priority: inv.ratio < 0.15 ? '中' : '低',
      href: '/stocks', ctaLabel: '管理投資',
      order: ORDER.investment,
      reason: '前面幾步做好之後，再用每月結餘逐步投入，不必一次到位。',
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
      order: savingsRate < 0 ? ORDER.negativeSavings : ORDER.savings,
      reason: savingsRate < 0
        ? '每月入不敷出，其他目標都會被慢慢吃掉，要先止血。'
        : '儲蓄率是其他目標的燃料，存得越多，還債和投資都越快。',
    });
  }

  const ord = { '高': 0, '中': 1, '低': 2 };
  return items.sort((a, b) => a.order - b.order || ord[a.priority] - ord[b.priority]);
}
