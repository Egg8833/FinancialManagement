"use client";

import { useEffect, useState } from 'react';
import type { AssetSnapshot, SnapshotDetail } from '../types';
import { apiFetch, ApiError } from '../lib/apiClient';

/** 已載入的細項(id → detail),跨開關視窗共用;快照建立後細項不會再變 */
const cache = new Map<string, SnapshotDetail | null>();
/** 這次查詢失敗(網路或伺服器暫時出錯):不再顯示載入中,下次開啟再試 */
const failed = new Set<string>();
const inflight = new Map<string, Promise<SnapshotDetail | null>>();

export function fetchDetail(id: string): Promise<SnapshotDetail | null> {
  const cached = cache.get(id);
  if (cached !== undefined) return Promise.resolve(cached);
  let p = inflight.get(id);
  if (!p) {
    failed.delete(id);
    p = apiFetch<{ data?: AssetSnapshot } | null>(`/api/user/snapshots/${encodeURIComponent(id)}`)
      .then(
        row => row?.data?.detail ?? null,
        // 已刪除(404)視為沒有細項並快取;其他錯誤(伺服器忙碌、限流、斷線)不快取,下次開啟再試
        err => (err instanceof ApiError && err.status === 404 ? null : undefined),
      )
      .then(detail => {
        if (detail !== undefined) cache.set(id, detail);
        else failed.add(id);
        return detail ?? null;
      })
      .finally(() => inflight.delete(id));
    inflight.set(id, p);
  }
  return p;
}

/**
 * 取得快照細項:本機已有 detail 就直接用;雲端摘要(hasDetail)則向伺服器取單筆。
 * 回傳 { details, loading },details 以快照 id 為鍵。
 */
export function useSnapshotDetails(snaps: (AssetSnapshot | undefined)[]) {
  const need = snaps.filter((s): s is AssetSnapshot => !!s && !s.detail && !!s.hasDetail);
  const needKey = need.map(s => s.id).join(',');
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (!needKey) return;
    let alive = true;
    const ids = needKey.split(',').filter(id => !cache.has(id));
    if (ids.length === 0) return;
    void Promise.all(ids.map(fetchDetail)).then(() => { if (alive) setVersion(v => v + 1); });
    return () => { alive = false; };
  }, [needKey]);

  const details = new Map<string, SnapshotDetail>();
  let loading = false;
  for (const s of snaps) {
    if (!s) continue;
    if (s.detail) { details.set(s.id, s.detail); continue; }
    if (!s.hasDetail) continue;
    const c = cache.get(s.id);
    if (c) details.set(s.id, c);
    else if (c === undefined && !failed.has(s.id)) loading = true;
  }
  return { details, loading };
}
