/**
 * 首頁要顯示哪些區塊。完全空白的新使用者(沒有資產、負債,也不是範例資料)
 * 若照常顯示,手機要滑過好幾個螢幕的 0 元與空白提示才到「資產分佈」,
 * 所以先收起沒有內容的區塊,讓畫面專注在記下第一筆資產。
 */
export interface HomeLayoutInput {
  assetsLoading: boolean;
  isDemoData: boolean;
  totalAssets: number;
  totalLiabilities: number;
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  snapshotCount: number;
  goalCount: number;
}

export interface HomeLayout {
  /** 只顯示淨資產卡(總資產、總負債都是 0,先不佔版面) */
  compactKpi: boolean;
  /** 今日變化(淨值變化、持股損益、扣款、配息) */
  showToday: boolean;
  /** 本月收支摘要 */
  showCashflow: boolean;
  /** 淨值走勢與每日紀錄 */
  showTrend: boolean;
  /** 財務目標縮成一行,按了才展開 */
  collapseGoals: boolean;
}

export function homeLayout(i: HomeLayoutInput): HomeLayout {
  // 載入中先當作有資料,避免資料到了區塊才冒出來、畫面跳動
  const blank = !i.assetsLoading && !i.isDemoData && i.totalAssets === 0 && i.totalLiabilities === 0;
  return {
    compactKpi: blank,
    showToday: !blank,
    showCashflow: !blank || i.totalMonthlyIncome > 0 || i.totalMonthlyExpense > 0,
    showTrend: !blank || i.snapshotCount > 0,
    collapseGoals: blank && i.goalCount === 0,
  };
}
