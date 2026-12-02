/**
 * 以固定並行數處理所有項目。每個項目都會被處理(某項失敗不會中斷其他項),
 * 全部結束後若有任何失敗,拋出第一個錯誤。
 *
 * shouldStop:每開始下一個項目前檢查一次;回傳 true 時不再開始新項目(已在處理中的會做完)。
 * 用於排程的時間預算,避免被平台強制中斷而沒有任何紀錄。
 * 回傳值為「沒有開始處理」的項目數。
 */
export async function forEachWithConcurrency<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
  opts: { shouldStop?: () => boolean } = {},
): Promise<{ notStarted: number }> {
  let next = 0;
  let stopped = false;
  const errors: unknown[] = [];
  const worker = async () => {
    while (next < items.length) {
      if (opts.shouldStop?.()) { stopped = true; return; }
      const item = items[next++];
      try { await fn(item); } catch (e) { errors.push(e); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (errors.length > 0) throw errors[0];
  return { notStarted: stopped ? items.length - next : 0 };
}

/** 以固定並行數對每個項目執行 fn,結果順序與輸入相同(fn 拋錯會讓整體失敗) */
export async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
