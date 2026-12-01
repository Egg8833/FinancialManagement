/** 新手引導相關的 localStorage key（集中管理，方便「重新顯示新手引導」一次重置） */

export const GETTING_STARTED_HIDDEN_KEY = 'assetdash-getting-started-hidden';
export const PAGE_INTRO_KEY_PREFIX = 'assetdash-intro-';

export const pageIntroKey = (id: string) => `${PAGE_INTRO_KEY_PREFIX}${id}`;

/**
 * 清除「入門清單已關閉」與各頁「說明卡已收起」的紀錄。
 * 歡迎視窗的 onboardingDone 由 SettingsContext 管理，呼叫端需另外 setOnboardingDone(false)。
 */
export function resetGuideStorage(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k === GETTING_STARTED_HIDDEN_KEY || k.startsWith(PAGE_INTRO_KEY_PREFIX))) keys.push(k);
    }
    keys.forEach(k => localStorage.removeItem(k));
  } catch {
    // storage 不可用時略過
  }
}
