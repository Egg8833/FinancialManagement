import type { Db } from '../db/client';
import { users, appState } from '../db/schema';
import { createEntityStore, type EntityStore } from './entityStore';
import { ApiError } from './apiHelpers';
import { generateAssetReportHtml, reportSubject } from '../lib/reportEmail';
import {
  buildPledgeAlertHtml,
  buildDividendReminderHtml, dividendReminderSubject, buildPriceAlertHtml, priceAlertSubject,
  buildBillReminderHtml, billReminderSubject, type BillReminderItem,
} from '../lib/alertEmails';
import { dueCardReminders } from '../lib/creditCard';
import { duePremiumReminders, pruneBillReminderSent } from '../lib/insurance';
import { planPriceAlerts, priceAlertHits } from '../lib/priceAlertNotify';
import { dueReminders, markReminded } from '../lib/dividendOutlook';
import { computeDividendOutlook, type GetUpcomingDividendData } from './reportDividends';
import type { UserReportResult } from './reportEngine';
import { forEachWithConcurrency } from '../lib/concurrency';
import { CRON_CONCURRENCY, CRON_TIME_BUDGET_MS } from './cronConfig';
import type { StockQuote } from '../types';
import { reportError } from '../lib/errorReporting';
import { dateStrInTimeZone } from '../lib/dateUtils';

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
  /** 查除息資料(報表股利區塊、除息提醒用);省略時報表不含股利、不寄除息提醒 */
  getUpcomingDividendData?: GetUpcomingDividendData;
  /** Email 白名單檢查:不在名單內的使用者整個跳過(不計算、不寄信);省略時不限制 */
  isRecipientAllowed?: (email: string) => boolean;
}

export interface DailyCheckSummary {
  processed: number;
  reportsSent: number;
  alertsSent: number;
  dividendRemindersSent: number;
  priceAlertsSent: number;
  billRemindersSent: number;
  /** 時間預算用完、這次沒輪到的使用者數(會由補跑排程處理) */
  notProcessed: number;
  failures: { userId: string; error: string }[];
}

const WRITE_ATTEMPTS = 3;

/**
 * 寫入一個 app_state 鍵:只讀這一筆(不讀整份設定),以 update(目前值) 算出新值。
 * 讀取與寫入之間被前端或其他排程實例改過(版本衝突/重複建立)時,重讀最新值重算後再寫;
 * 否則「已寄送」紀錄寫不進去,補跑排程會再寄一次同樣的信。
 */
export async function writeAppStateValue(
  db: Db, userId: string, key: string, update: (prev: unknown) => unknown,
  store: Pick<EntityStore, 'get' | 'create' | 'update'> = appStateStore,
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const row = await store.get(db, userId, key);
    const prev = row ? (row.data as { value?: unknown }).value : undefined;
    const data = { id: key, value: update(prev) };
    try {
      if (row) await store.update(db, userId, key, data, row.version);
      else await store.create(db, userId, key, data);
      return;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 409) || attempt >= WRITE_ATTEMPTS) throw e;
    }
  }
}

const asRecord = (v: unknown): Record<string, string> =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, string> : {});

function isReportDue(
  schedule: 'none' | 'weekly' | 'monthly',
  lastSent: string,
  todayStr: string,
): boolean {
  if (schedule === 'none') return false;
  if (lastSent === todayStr) return false;
  if (schedule === 'weekly') return new Date(`${todayStr}T00:00:00Z`).getUTCDay() === 1;
  return todayStr.endsWith('-01');
}

export async function runDailyCheck(deps: DailyCheckDeps): Promise<DailyCheckSummary> {
  const startedAt = Date.now();
  const budget = deps.timeBudgetMs ?? CRON_TIME_BUDGET_MS;
  const db = deps.getDb();
  const today = new Date();
  const todayStr = dateStrInTimeZone(today); // 伺服器在 UTC,「今天」以台灣為準

  const allowed = deps.isRecipientAllowed;
  const allUsers = (await db.select({ id: users.id, email: users.email }).from(users))
    .filter(u => !allowed || (!!u.email && allowed(u.email)));

  const summary: DailyCheckSummary = { processed: 0, reportsSent: 0, alertsSent: 0, dividendRemindersSent: 0, priceAlertsSent: 0, billRemindersSent: 0, notProcessed: 0, failures: [] };
  if (allUsers.length === 0) return summary;

  let quotes: QuoteMap | undefined;
  if (deps.prefetchQuotes) {
    try {
      quotes = await deps.prefetchQuotes(db);
    } catch (e) {
      // 批次查價失敗不中斷:改由個別使用者各自查
      console.error('[daily-check] prefetch quotes failed:', e instanceof Error ? e.message : 'unknown');
      reportError(e, { area: 'daily-check', step: 'prefetch' });
    }
  }

  const { notStarted } = await forEachWithConcurrency(allUsers, deps.concurrency ?? CRON_CONCURRENCY, async (user) => {
    summary.processed += 1;
    if (!user.email) return;

    const fail = (e: unknown) => {
      const error = e instanceof Error ? e : new Error(String(e));
      // 只記錄 userId,不含 email 等 PII
      console.error(`[daily-check] user ${user.id} failed`, error);
      reportError(error, { area: 'daily-check' });
      summary.failures.push({ userId: user.id, error: error.message });
    };
    /** 每種信各自處理錯誤:前一封寄失敗不影響後面的提醒 */
    const step = async (run: () => Promise<void>) => {
      try { await run(); } catch (e) { fail(e); }
    };

    let result: UserReportResult;
    try {
      result = await deps.computeUserReport(db, user.id, quotes);
    } catch (e) {
      fail(e);
      return;
    }
    const to = user.email;
    const { pledgeAlert } = result;

    // 最緊急的先寄:追繳有時效
    if (pledgeAlert && result.pledgeAlertLastSent[pledgeAlert.level] !== todayStr) await step(async () => {
      const isDanger = pledgeAlert.level === 'danger';
      const html = buildPledgeAlertHtml({
        isDanger,
        platformName: pledgeAlert.platform,
        ratio: pledgeAlert.ratio,
        pledgeData: pledgeAlert.pledgeData,
      });
      const subject = isDanger
        ? `[緊急] 質押維持率 ${pledgeAlert.ratio.toFixed(1)}% 已低於追繳線 — 請立即補繳或還款`
        : `[注意] 質押維持率 ${pledgeAlert.ratio.toFixed(1)}% 已進入警戒區 — 建議補繳擔保品`;
      await deps.sendEmail({ to, subject, html });
      const level = pledgeAlert.level;
      // 以資料庫最新值為基礎:前端也會寫這個鍵,不能用讀報表時的舊值蓋掉另一個等級的紀錄
      await writeAppStateValue(db, user.id, 'pledgeAlertLastSent', prev => ({
        ...result.pledgeAlertLastSent,
        ...asRecord(prev),
        [level]: todayStr,
      }));
      summary.alertsSent += 1;
    });

    const reportDue = isReportDue(result.reportSchedule, result.lastReportSent, todayStr);
    // 只有要寄報表或開了除息提醒時才查外部除息資料(避免每天為所有人多打 API);查詢失敗回 undefined
    const outlook = reportDue || result.dividendReminder
      ? await computeDividendOutlook(result, deps.getUpcomingDividendData, todayStr)
      : undefined;

    if (reportDue) await step(async () => {
      const html = generateAssetReportHtml({ ...result.reportPayload, dividends: outlook });
      await deps.sendEmail({
        to,
        subject: reportSubject(today),
        html,
      });
      await writeAppStateValue(db, user.id, 'lastReportSent', () => todayStr);
      summary.reportsSent += 1;
    });

    if (result.dividendReminder && outlook) await step(async () => {
      const due = dueReminders(outlook.upcoming, todayStr, result.dividendReminderSent);
      if (due.length > 0) {
        await deps.sendEmail({ to, subject: dividendReminderSubject(due), html: buildDividendReminderHtml(due) });
        await writeAppStateValue(db, user.id, 'dividendReminderSent', () => markReminded(result.dividendReminderSent, due, todayStr));
        summary.dividendRemindersSent += 1;
      }
    });

    if (result.priceAlertEmail) await step(async () => {
      const { due, nextSent } = planPriceAlerts(
        priceAlertHits(result.reportPayload.stockItems), result.priceAlertSent,
        new Set(result.reportPayload.stockItems.filter(s => !(s.currentPrice > 0)).map(s => s.symbol)),
      );
      if (due.length > 0) {
        await deps.sendEmail({ to, subject: priceAlertSubject(due), html: buildPriceAlertHtml(due) });
        summary.priceAlertsSent += 1;
      }
      // 紀錄只保留仍觸發中的(離開後再觸發會重新通知);有變動才寫回
      if (nextSent.join('|') !== result.priceAlertSent.join('|')) {
        await writeAppStateValue(db, user.id, 'priceAlertSent', () => nextSent);
      }
    });

    if (result.billReminder) await step(async () => {
      const cards = dueCardReminders(result.creditCards, todayStr, result.billReminderSent);
      const premiums = duePremiumReminders(result.insurancePolicies, todayStr, result.billReminderSent);
      const items: BillReminderItem[] = [
        ...cards.map(c => ({ kind: 'card' as const, name: c.name, dueDate: c.dueDate, daysLeft: c.daysLeft, amount: c.amount, note: c.autopay ? '自動扣繳，請確認帳戶餘額' : undefined })),
        ...premiums.map(p => ({ kind: 'premium' as const, name: p.name, dueDate: p.dueDate, daysLeft: p.daysLeft, amount: p.amount, note: p.insurer || undefined })),
      ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      if (items.length > 0) {
        await deps.sendEmail({ to, subject: billReminderSubject(items), html: buildBillReminderHtml(items) });
        const keys = [...cards.map(c => c.key), ...premiums.map(p => p.key)];
        await writeAppStateValue(db, user.id, 'billReminderSent', () => pruneBillReminderSent([...result.billReminderSent, ...keys], todayStr));
        summary.billRemindersSent += 1;
      }
    });
  }, { shouldStop: () => Date.now() - startedAt > budget });

  summary.notProcessed = notStarted;
  if (notStarted > 0) {
    console.warn(`[daily-check] time budget exhausted, ${notStarted} users left for the catch-up run`);
  }
  return summary;
}
