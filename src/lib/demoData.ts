import type { AssetCategory, AssetSnapshot, FinancialGoal } from '../types';

/**
 * 新手體驗用的範例 / 範本資料（純資料與純函式，不碰 storage）。
 */

/** 常用資產類別範本：讓使用者一鍵建立空白分類，再自行填入金額 */
export const ASSET_CATEGORY_TEMPLATES: Omit<AssetCategory, 'updatedAt'>[] = [
  {
    id: 'liquid', title: '流動資金', description: '現金、活存、定存與數位支付',
    colorClass: 'bg-emerald-400', bgClass: 'bg-emerald-50', items: [],
  },
  {
    id: 'investment', title: '投資', description: '股票、ETF、基金、加密貨幣',
    colorClass: 'bg-indigo-500', bgClass: 'bg-indigo-50', items: [],
  },
  {
    id: 'fixed', title: '固定資產', description: '房地產與車輛',
    colorClass: 'bg-blue-500', bgClass: 'bg-blue-50', items: [],
  },
  {
    id: 'receivable', title: '應收款', description: '借給別人、待收回的款項',
    colorClass: 'bg-sky-400', bgClass: 'bg-sky-50', items: [],
  },
];

/** 財務目標快速範本 */
export type GoalTemplate = Pick<FinancialGoal, 'name' | 'icon' | 'color'> & {
  hint: string;
  /** 依每月支出估算建議目標金額；無支出資料時用 fallback */
  suggestTarget: (monthlyExpense: number) => number;
};

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    name: '緊急預備金', icon: 'emergency', color: '#10b981',
    hint: '6 個月生活費',
    suggestTarget: exp => roundTo10k(exp > 0 ? exp * 6 : 300000),
  },
  {
    name: '購屋頭期款', icon: 'home', color: '#6366f1',
    hint: '房價 2～3 成',
    suggestTarget: () => 3000000,
  },
  {
    name: '出國旅遊基金', icon: 'travel', color: '#f59e0b',
    hint: '一年一次小旅行',
    suggestTarget: () => 100000,
  },
];

function roundTo10k(n: number): number {
  return Math.max(10000, Math.round(n / 10000) * 10000);
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 以目前的資產數字往回推，產生「僅供預覽」的歷史快照（不會寫入任何儲存）。
 * 每月約成長 1.2%，帶一點起伏讓曲線看起來自然；最後一筆等於目前值。
 */
export function buildPreviewSnapshots(
  current: { totalAssets: number; totalLiabilities: number },
  today: Date = new Date(),
  months = 6,
): AssetSnapshot[] {
  const wiggle = [0, 0.006, -0.004, 0.008, -0.002, 0.004, -0.006, 0.003, 0.001, -0.003, 0.005, 0];
  const result: AssetSnapshot[] = [];
  for (let i = months; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, Math.min(today.getDate(), 28));
    const factor = i === 0 ? 1 : Math.pow(1 / 1.012, i) * (1 + wiggle[i % wiggle.length]);
    const totalAssets = Math.round(current.totalAssets * factor);
    // 負債隨時間緩慢下降（往回推則較高）
    const totalLiabilities = Math.round(current.totalLiabilities * (1 + 0.008 * i));
    result.push({
      id: `preview-${i}`,
      date: toDateStr(i === 0 ? today : d),
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
    });
  }
  return result;
}
