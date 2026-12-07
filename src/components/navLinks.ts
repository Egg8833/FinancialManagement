import { LayoutDashboard, Wallet, Coins, TrendingUp, ShieldCheck, Heart, Flame, type LucideIcon } from 'lucide-react';

export interface NavLink {
  href: string;
  label: string;
  Icon: LucideIcon;
  /** 手機底部列直接顯示(其餘收在「更多」) */
  primary?: boolean;
}

/** 全站導覽:桌機導覽列、手機側欄、手機底部列共用同一份名稱與順序 */
export const NAV_LINKS: NavLink[] = [
  { href: '/', label: '總覽', Icon: LayoutDashboard, primary: true },
  { href: '/cashflow', label: '收支', Icon: Wallet, primary: true },
  { href: '/debt', label: '負債', Icon: Coins, primary: true },
  { href: '/stocks', label: '投資', Icon: TrendingUp, primary: true },
  { href: '/insurance', label: '保單', Icon: ShieldCheck },
  { href: '/health', label: '健康', Icon: Heart },
  { href: '/fire', label: 'FIRE', Icon: Flame },
];

export function isNavActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}

/** 手機底部「更多」按鈕用:打開 Navbar 的側欄 */
export const OPEN_NAV_EVENT = 'compass:open-nav';
