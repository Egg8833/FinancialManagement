import type { Db } from '../db/client';
import { users, snapshots } from '../db/schema';
import { createEntityStore } from './entityStore';
import { SNAPSHOT_SUMMARY } from './snapshotSummary';
import { forEachWithConcurrency } from '../lib/concurrency';
import { planSnapshotSave } from '../lib/snapshotMerge';
import { dateStrInTimeZone } from '../lib/dateUtils';
import type { AssetSnapshot, StockQuote } from '../types';
import { CRON_CONCURRENCY, CRON_TIME_BUDGET_MS } from './cronConfig';
import { reportError } from '../lib/errorReporting';

const snapshotsStore = createEntityStore(snapshots);

type QuoteMap = Record<string, StockQuote>;

export interface DailySnapshotDeps {
  getDb: () => Db;
  computeUserSnapshot: (
    db: Db, userId: string, opts: { date: string; history: AssetSnapshot[]; quotes?: QuoteMap },
  ) => Promise<AssetSnapshot | null>;
  /** 預先批次查好所有人持股的報價(省略時由個別使用者各自查) */
  prefetchQuotes?: (db: Db) => Promise<QuoteMap>;
  now?: () => Date;
  /** 時間預算(毫秒);用完就不再開始處理新的使用者 */
  timeBudgetMs?: number;
  concurrency?: number;
}

export interface DailySnapshotSummary {
  date: string;
  processed: number;
  created: number;
  /** 當天已有紀錄(使用者自己開網頁或手動記錄過)而略過 */
  skippedExisting: number;
  /** 沒有任何資產資料而略過 */
  skippedEmpty: number;
  /** 時間預算用完、這次沒輪到的使用者數(會由補跑排程處理) */
  notProcessed: number;
  failures: { userId: string; error: string }[];
}

/**
 * 每日排程:替每位登入使用者補記「今天」的資產快照,讓沒打開網頁的日子也有紀錄。
 * - 日期以台灣時區計算(伺服器在 UTC 執行)
 * - 當天已有快照就不覆蓋(使用者手動或網頁自動記錄的優先),因此可安全地重複執行(補跑)
 * - 與前端相同:保留最近 365 筆,超過的舊快照一併刪除
 */
export async function runDailySnapshot(deps: DailySnapshotDeps): Promise<DailySnapshotSummary> {
  const startedAt = Date.now();
  const budget = deps.timeBudgetMs ?? CRON_TIME_BUDGET_MS;
  const db = deps.getDb();
  const date = dateStrInTimeZone(deps.now?.() ?? new Date());
  const allUsers = await db.select({ id: users.id }).from(users);
  const summary: DailySnapshotSummary = {
    date, processed: 0, created: 0, skippedExisting: 0, skippedEmpty: 0, notProcessed: 0, failures: [],
  };
  if (allUsers.length === 0) return summary;

  let quotes: QuoteMap | undefined;
  if (deps.prefetchQuotes) {
    try {
      quotes = await deps.prefetchQuotes(db);
    } catch (e) {
      // 批次查價失敗不中斷:改由個別使用者各自查
      console.error('[daily-snapshot] prefetch quotes failed:', e instanceof Error ? e.message : 'unknown');
      reportError(e, { area: 'daily-snapshot', step: 'prefetch' });
    }
  }

  const { notStarted } = await forEachWithConcurrency(allUsers, deps.concurrency ?? CRON_CONCURRENCY, async (user) => {
    summary.processed += 1;
    try {
      // 只讀摘要:每筆快照的細項動輒數 KB,判斷今天有沒有、計算新快照都用不到
      const rows = await snapshotsStore.getAllSummaries(db, user.id, SNAPSHOT_SUMMARY);
      const history = rows
        .map(r => r.data as AssetSnapshot)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (history.some(s => s.date === date)) {
        summary.skippedExisting += 1;
        return;
      }

      const snap = await deps.computeUserSnapshot(db, user.id, { date, history, quotes });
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
      reportError(error, { area: 'daily-snapshot' });
      summary.failures.push({ userId: user.id, error: error.message });
    }
  }, { shouldStop: () => Date.now() - startedAt > budget });

  summary.notProcessed = notStarted;
  if (notStarted > 0) {
    console.warn(`[daily-snapshot] time budget exhausted, ${notStarted} users left for the catch-up run`);
  }
  return summary;
}
