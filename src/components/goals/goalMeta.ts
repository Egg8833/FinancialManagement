/** 財務目標的圖示、顏色等共用常數 */
import { Target, Home, Car, Plane, Shield, BookOpen, TrendingUp, type LucideProps } from 'lucide-react';
import type { FinancialGoal } from '../../types';
import { localDateStr } from '../../lib/dateUtils';
import { daysBetween } from '../../lib/todaySummary';

export const GOAL_ICONS: Record<FinancialGoal['icon'], React.FC<LucideProps>> = {
  home: Home,
  car: Car,
  travel: Plane,
  emergency: Shield,
  retirement: TrendingUp,
  education: BookOpen,
  other: Target,
};

export const GOAL_ICON_LABELS: Record<FinancialGoal['icon'], string> = {
  home: '🏠 購屋',
  car: '🚗 購車',
  travel: '✈️ 旅遊',
  emergency: '🛡️ 緊急備用',
  retirement: '📈 退休',
  education: '📚 教育',
  other: '🎯 其他',
};

export const COLOR_OPTIONS = [
  { label: '靛藍', value: '#6366f1' },
  { label: '翡翠', value: '#10b981' },
  { label: '天藍', value: '#3b82f6' },
  { label: '玫瑰', value: '#f43f5e' },
  { label: '橙黃', value: '#f59e0b' },
  { label: '紫色', value: '#8b5cf6' },
];

/** 距離目標日還有幾天(日曆天;今天 = 0,已過 = 負數) */
export function daysUntil(deadline: string, today: string = localDateStr()): number {
  return daysBetween(today, deadline);
}
