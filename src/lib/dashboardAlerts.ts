import type { AssetCategory, PledgeItem } from '../types';
import { formatMoney, MASK } from './moneyFormat';
import type { BudgetUsage } from './categoryBudget';
import type { CardReminder } from './creditCard';

export type DashboardAlert = { level: 'warn' | 'info'; message: string; href: string; cta: string };

/** 緊急預備金低於幾個月就提醒 */
export const RUNWAY_WARN_MONTHS = 3;
/** 借貸年利率超過多少 % 就提醒 */
export const HIGH_BORROW_APY = 10;

/** 流動資金類別的總額 */
export function liquidAssetsOf(assets: AssetCategory[]): number {
  return assets.find(c => c.id === 'liquid')?.items.reduce((s, i) => s + i.amount, 0) ?? 0;
}

/** 首頁警示:信用卡快到期、本月現金流為負、緊急預備金不足、高利率借貸、類別預算快用完或超支 */
export function dashboardAlerts(p: {
  monthlyNetCashFlow: number;
  runwayMonths: number | null;
  pledgeItems: PledgeItem[];
  showValues: boolean;
  /** 已達提醒門檻的類別預算(見 lib/categoryBudget) */
  budgetUsage?: BudgetUsage[];
  /** 繳款截止日快到或已逾期、尚未繳的信用卡(見 lib/creditCard dueCardReminders) */
  cardReminders?: CardReminder[];
}): DashboardAlert[] {
  const out: DashboardAlert[] = [];
  for (const c of p.cardReminders ?? []) {
    const amount = p.showValues ? ` ${formatMoney(c.amount)}，` : ' ';
    const date = `${Number(c.dueDate.slice(5, 7))}/${Number(c.dueDate.slice(8))}`;
    const when = c.daysLeft < 0 ? `已逾期 ${-c.daysLeft} 天（${date} 截止）`
      : c.daysLeft === 0 ? `今天（${date}）截止`
      : `${c.daysLeft} 天後（${date}）截止`;
    const tail = c.autopay ? '，會自動扣繳，記得確認帳戶餘額' : '';
    out.push({
      level: c.daysLeft <= 0 && !c.autopay ? 'warn' : 'info',
      message: `「${c.name}」卡費${amount}${when}${tail}`,
      href: '/debt#section-card',
      cta: c.autopay ? '查看信用卡' : '繳完按已繳',
    });
  }
  if (p.monthlyNetCashFlow < 0) {
    const amount = p.showValues ? formatMoney(p.monthlyNetCashFlow) : MASK;
    out.push({ level: 'warn', message: `本月預計現金流為負（${amount}），支出超過收入`, href: '/cashflow', cta: '調整預算' });
  }
  if (p.runwayMonths !== null && p.runwayMonths < RUNWAY_WARN_MONTHS) {
    out.push({ level: 'warn', message: `緊急預備金只夠用 ${p.runwayMonths.toFixed(1)} 個月，建議先多存一點現金`, href: '/cashflow', cta: '查看現金流' });
  }
  for (const item of p.pledgeItems) {
    if (item.apy > HIGH_BORROW_APY) {
      out.push({ level: 'warn', message: `「${item.name}」借貸年利率 ${item.apy}%，注意資金成本`, href: '/debt', cta: '查看負債' });
    }
  }
  for (const u of p.budgetUsage ?? []) {
    const href = '/cashflow#category';
    if (u.ratio >= 1) {
      const detail = p.showValues ? `（${formatMoney(u.spent)} / ${formatMoney(u.budget)}）` : '';
      out.push({ level: 'warn', message: `「${u.category}」本月支出已超出預算${detail}`, href, cta: '查看預算' });
    } else {
      out.push({ level: 'info', message: `「${u.category}」本月已用掉預算的 ${Math.floor(u.ratio * 100)}%`, href, cta: '查看預算' });
    }
  }
  return out;
}
