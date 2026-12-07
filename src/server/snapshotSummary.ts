/**
 * 快照列表只回傳摘要:每筆快照的 detail(每個資產、個股、支出的細項)只有在開啟「快照明細」時才需要,
 * 一年 365 筆全部帶上會讓每次載入多下載數百 KB。摘要以 hasDetail 標記伺服器上有細項,
 * 前端需要時再以單筆 API 取得。
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export function summarizeSnapshot(data: unknown): unknown {
  if (!isObj(data) || !('detail' in data)) return data;
  const { detail, ...rest } = data;
  return detail ? { ...rest, hasDetail: true } : rest;
}

/**
 * 寫入時保留細項:前端手上的快照是摘要版(沒有 detail),若以它整批取代或更新,
 * 不應把伺服器上的細項刪掉。
 */
export const preserveSnapshotDetail = {
  needsExisting: (incoming: unknown) => isObj(incoming) && !incoming.detail,
  merge(incoming: unknown, existing: unknown): unknown {
    if (!isObj(incoming) || incoming.detail || !isObj(existing) || !existing.detail) return incoming;
    // 同一天的快照才沿用(同 id 但日期不同表示是另一筆資料)
    if (incoming.date !== existing.date) return incoming;
    return { ...incoming, detail: existing.detail };
  },
};
