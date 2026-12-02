import type { Db } from '../db/client';
import { users, snapshots } from '../db/schema';
import { createEntityStore } from './entityStore';
import { forEachWithConcurrency } from '../lib/concurrency';
import { planSnapshotSave } from '../lib/snapshotMerge';
import { dateStrInTimeZone } from '../lib/dateUtils';
import type { AssetSnapshot } from '../types';

/** 同時處理的使用者數(每位要查 DB + 報價;序列處理在使用者變多時會超過 cron 的 60 秒上限) */
const CONCURRENCY = 5;

const snapshotsStore = createEntityStore(snapshots);

export interface DailySnapshotDeps {
  getDb: () => Db;
  computeUserSnapshot: (db: Db, userId: string, opts: { date: string; history: AssetSnapshot[] }) => Promise<AssetSnapshot | null>;
  now?: () => Date;
}

export interface DailySnapshotSummary {
  date: string;
  processed: number;
  created: number;
  /** 當天已有紀錄(使用者自己開網頁或手動記錄過)而略過 */
  skippedExisting: number;
  /** 沒有任何資產資料而略過 */
  skippedEmpty: number;
  failures: { userId: string; error: string }[];
}

/**
 * 每日排程:替每位登入使用者補記「今天」的資產快照,讓沒打開網頁的日子也有紀錄。
 * - 日期以台灣時區計算(伺服器在 UTC 執行)
 * - 當天已有快照就不覆蓋(使用者手動或網頁自動記錄的優先)
 * - 與前端相同:保留最近 365 筆,超過的舊快照一併刪除
 */
export async function runDailySnapshot(deps: DailySnapshotDeps): Promise<DailySnapshotSummary> {
  const db = deps.getDb();
  const date = dateStrInTimeZone(deps.now?.() ?? new Date());
  const allUsers = await db.select({ id: users.id }).from(users);
  const summary: DailySnapshotSummary = {
    date, processed: 0, created: 0, skippedExisting: 0, skippedEmpty: 0, failures: [],
  };

  await forEachWithConcurrency(allUsers, CONCURRENCY, async (user) => {
    summary.processed += 1;
    try {
      const rows = await snapshotsStore.getAll(db, user.id);
      const history = rows
        .map(r => r.data as AssetSnapshot)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (history.some(s => s.date === date)) {
        summary.skippedExisting += 1;
        return;
      }

      const snap = await deps.computeUserSnapshot(db, user.id, { date, history });
      if (!snap) {
        summary.skippedEmpty += 1;
        return;
      }

      const { removeIds } = planSnapshotSave(history, snap);
      await snapshotsStore.create(db, user.id, snap.id, snap);
      // 裁切舊快照屬於清理動作,失敗不影響新快照已寫入
      await Promise.allSettled(removeIds.map(id => snapshotsStore.remove(db, user.id, id)));
      summary.created += 1;
    } catch (e: unknown) {
      const error = e instanceof Error ? e : new Error(String(e));
      // 只記錄 userId,不含 email 等 PII
      console.error(`[daily-snapshot] user ${user.id} failed`, error);
      summary.failures.push({ userId: user.id, error: error.message });
    }
  });

  return summary;
}
