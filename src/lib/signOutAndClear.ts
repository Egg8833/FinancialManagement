import { signOut } from 'next-auth/react';
import { clearCloudCache } from './cloudCache';

/**
 * 登出並清除 Service Worker 的快取與本機雲端資料快取,避免共用電腦上留下先前使用者的資料。
 * 清快取失敗不影響登出。
 */
export async function signOutAndClear(): Promise<void> {
  clearCloudCache();
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch {
    // 忽略:部分瀏覽器(例如隱私模式)不允許存取 Cache Storage
  }
  await signOut();
}
