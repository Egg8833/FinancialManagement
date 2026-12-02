import type { Db } from '../db/client';
import { users, appState } from '../db/schema';
import { createEntityStore } from './entityStore';
import { generateAssetReportHtml, buildPledgeAlertHtml } from '../lib/mail';
import type { UserReportResult } from './reportEngine';
import { forEachWithConcurrency } from '../lib/concurrency';
import { CRON_CONCURRENCY, CRON_TIME_BUDGET_MS } from './cronConfig';
import type { StockQuote } from '../types';

type QuoteMap = Record<string, StockQuote>;

const appStateStore = createEntityStore(appState);

export interface DailyCheckDeps {
  getDb: () => Db;
  computeUserReport: (db: Db, userId: string, quotes?: QuoteMap) => Promise<UserReportResult>;
  sendEmail: (args: { to: string; subject: string; html: string }) => Promise<unknown>;
  /** 預先批次查好所有人持股的報價(省略時由個別使用者各自查) */
  prefetchQuotes?: (db: Db) => Promise<QuoteMap>;
  /** 時間預算(毫秒);用完就不再開始處理新的使用者 */
  timeBudgetMs?: number;
  concurrency?: number;
}

export interface DailyCheckSummary {
  processed: number;
  reportsSent: number;
  alertsSent: number;
  /** 時間預算用完、這次沒輪到的使用者數(會由補跑排程處理) */
  notProcessed: number;
  failures: { userId: string; error: string }[];
}

async function setAppStateValue(db: Db, userId: string, key: string, value: unknown): Promise<void> {
  const existing = await appStateStore.getAll(db, userId);
  const row = existing.find(r => r.id === key);
  if (row) {
    await appStateStore.update(db, userId, key, { id: key, value }, row.version);
  } else {
    await appStateStore.create(db, userId, key, { id: key, value });
  }
}

function isReportDue(
  schedule: 'none' | 'weekly' | 'monthly',
  lastSent: string,
  today: Date,
  todayStr: string,
): boolean {
  if (schedule === 'none') return false;
  if (lastSent === todayStr) return false;
  if (schedule === 'weekly') return today.getDay() === 1;
  return today.getDate() === 1;
}

export async function runDailyCheck(deps: DailyCheckDeps): Promise<DailyCheckSummary> {
  const startedAt = Date.now();
  const budget = deps.timeBudgetMs ?? CRON_TIME_BUDGET_MS;
  const db = deps.getDb();
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  const allUsers = await db.select({ id: users.id, email: users.email }).from(users);

  const summary: DailyCheckSummary = { processed: 0, reportsSent: 0, alertsSent: 0, notProcessed: 0, failures: [] };
  if (allUsers.length === 0) return summary;

  let quotes: QuoteMap | undefined;
  if (deps.prefetchQuotes) {
    try {
      quotes = await deps.prefetchQuotes(db);
    } catch (e) {
      // 批次查價失敗不中斷:改由個別使用者各自查
      console.error('[daily-check] prefetch quotes failed:', e instanceof Error ? e.message : 'unknown');
    }
  }

  const { notStarted } = await forEachWithConcurrency(allUsers, deps.concurrency ?? CRON_CONCURRENCY, async (user) => {
    summary.processed += 1;
    if (!user.email) return;

    try {
      const result = await deps.computeUserReport(db, user.id, quotes);

      if (isReportDue(result.reportSchedule, result.lastReportSent, today, todayStr)) {
        const html = generateAssetReportHtml(result.reportPayload);
        await deps.sendEmail({
          to: user.email,
          subject: `🧭 資產羅盤 資產報表 - ${today.toLocaleDateString('zh-TW')}`,
          html,
        });
        await setAppStateValue(db, user.id, 'lastReportSent', todayStr);
        summary.reportsSent += 1;
      }

      if (result.pledgeAlert && result.pledgeAlertLastSent[result.pledgeAlert.level] !== todayStr) {
        const isDanger = result.pledgeAlert.level === 'danger';
        const html = buildPledgeAlertHtml({
          isDanger,
          platformName: result.pledgeAlert.platform,
          ratio: result.pledgeAlert.ratio,
          pledgeData: result.pledgeAlert.pledgeData,
        });
        const subject = isDanger
          ? `[緊急] 質押維持率 ${result.pledgeAlert.ratio.toFixed(1)}% 已低於追繳線 — 請立即補繳或還款`
          : `[注意] 質押維持率 ${result.pledgeAlert.ratio.toFixed(1)}% 已進入警戒區 — 建議補繳擔保品`;
        await deps.sendEmail({ to: user.email, subject, html });
        await setAppStateValue(db, user.id, 'pledgeAlertLastSent', {
          ...result.pledgeAlertLastSent,
          [result.pledgeAlert.level]: todayStr,
        });
        summary.alertsSent += 1;
      }
    } catch (e: unknown) {
      const error = e instanceof Error ? e : new Error(String(e));
      // 只記錄 userId,不含 email 等 PII
      console.error(`[daily-check] user ${user.id} failed`, error);
      summary.failures.push({ userId: user.id, error: error.message });
    }
  }, { shouldStop: () => Date.now() - startedAt > budget });

  summary.notProcessed = notStarted;
  if (notStarted > 0) {
    console.warn(`[daily-check] time budget exhausted, ${notStarted} users left for the catch-up run`);
  }
  return summary;
}
