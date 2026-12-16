"use client";

import { useEffect } from 'react';

/**
 * 桌機瀏覽器:游標停在「已聚焦」的數字欄位上捲動滑鼠滾輪,會直接改掉欄位的數字
 * (例如想往下捲頁面,利率 2.5 被改成 2.49)。捲動時先讓欄位失去焦點,頁面照常捲動、數字不變。
 */
export function useNumberWheelGuard(): void {
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type === 'number' && e.target === el) el.blur();
    };
    document.addEventListener('wheel', onWheel, { passive: true });
    return () => document.removeEventListener('wheel', onWheel);
  }, []);
}
