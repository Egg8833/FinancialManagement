/** 離開頁面(分頁隱藏)超過這段時間再回來,才視為「可能在其他裝置改過資料」而重新載入 */
export const RETURN_REFRESH_MIN_AWAY_MS = 30_000;

type VisibilityTarget = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

/**
 * 監聽「使用者離開分頁一段時間後又回來」。用於雲端模式:在手機改了資料,
 * 切回電腦上早已開著的分頁時重新載入,避免顯示舊資料、之後編輯才撞到版本衝突。
 * 短暫切走(低於 minAwayMs)不觸發,避免頻繁切換分頁時一直打 API。
 * 回傳取消監聽的函式。
 */
export function subscribeReturnToPage(
  onReturn: () => void,
  opts: { minAwayMs?: number; target?: VisibilityTarget; now?: () => number } = {},
): () => void {
  const target = opts.target ?? document;
  const now = opts.now ?? Date.now;
  const minAwayMs = opts.minAwayMs ?? RETURN_REFRESH_MIN_AWAY_MS;
  let hiddenAt: number | null = target.visibilityState === 'hidden' ? now() : null;

  const handle = () => {
    if (target.visibilityState === 'hidden') {
      hiddenAt ??= now();
      return;
    }
    if (hiddenAt === null) return;
    const away = now() - hiddenAt;
    hiddenAt = null;
    if (away >= minAwayMs) onReturn();
  };

  target.addEventListener('visibilitychange', handle);
  return () => target.removeEventListener('visibilitychange', handle);
}
