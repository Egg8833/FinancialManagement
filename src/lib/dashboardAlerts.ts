import type { AssetCategory, StakingItem } from '../types';
import { isBorrow } from './stakingType';
import { formatMoney, MASK } from './moneyFormat';

export type DashboardAlert = { level: 'warn' | 'info'; message: string; href: string; cta: string };

/** 現金彈藥低於幾個月就提醒 */
export const RUNWAY_WARN_MONTHS = 3;
/** 借貸年利率超過多少 % 就提醒 */
export const HIGH_BORROW_APY = 10;

/** 流動資金類別的總額 */
export function liquidAssetsOf(assets: AssetCategory[]): number {
  return assets.find(c => c.id === 'liquid')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
}

/** 首頁警示:本月現金流為負、現金彈藥不足、高利率借貸 */
export function dashboardAlerts(p: {
  monthlyNetCashFlow: number;
  runwayMonths: number | null;
  stakingItems: StakingItem[];
  showValues: boolean;
}): DashboardAlert[] {
  const out: DashboardAlert[] = [];
  if (p.monthlyNetCashFlow < 0) {
    const amount = p.showValues ? formatMoney(p.monthlyNetCashFlow) : MASK;
    out.push({ level: 'warn', message: `本月預計現金流為負（${amount}），支出超過收入`, href: '/cashflow', cta: '調整預算' });
  }
  if (p.runwayMonths !== null && p.runwayMonths < RUNWAY_WARN_MONTHS) {
    out.push({ level: 'warn', message: `現金彈藥僅剩 ${p.runwayMonths.toFixed(1)} 個月，建議補充流動資金`, href: '/cashflow', cta: '查看現金流' });
  }
  for (const item of p.stakingItems.filter(isBorrow)) {
    if (item.apy > HIGH_BORROW_APY) {
      out.push({ level: 'warn', message: `「${item.name}」借貸年利率 ${item.apy}%，注意資金成本`, href: '/debt', cta: '查看負債' });
    }
  }
  return out;
}
