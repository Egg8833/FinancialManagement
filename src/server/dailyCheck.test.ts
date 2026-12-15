import { describe, it, expect, vi, beforeEach } from 'vitest';

// entityStore.ts -> apiHelpers.ts imports ../auth (next-auth), which fails to resolve
// under vitest's module graph; mock it out as entityStore.test.ts already does.
vi.mock('../auth', () => ({
  auth: vi.fn(),
}));

import { createTestDb, createTestUser } from '../db/testDb';
import type { Db } from '../db/client';
import { appState } from '../db/schema';
import { createEntityStore } from './entityStore';
import { runDailyCheck, writeAppStateValue } from './dailyCheck';
import type { UserReportResult } from './reportEngine';

const appStateStore = createEntityStore(appState);
let db: Db;

const baseReport = (overrides: Partial<UserReportResult> = {}): UserReportResult => ({
  reportPayload: {
    totalAssets: 0, totalLiabilities: 0, netWorth: 0,
    totalMonthlyIncome: 0, totalMonthlyExpense: 0, monthlyNetCashFlow: 0,
    usdToTwd: 32, combinedAssets: [], combinedLiabilities: [], loans: [], pledgeItems: [], stockItems: [],
    generatedAt: new Date().toISOString(),
  },
  pledgeAlert: null,
  reportSchedule: 'none',
  lastReportSent: '',
  pledgeAlertLastSent: { warning: '', danger: '' },
  dividendInput: { stocks: [], records: [], currencies: {}, names: {}, usdToTwd: 32 },
  dividendReminder: false,
  dividendReminderSent: [],
  priceAlertEmail: false,
  priceAlertSent: [],
  billReminder: false,
  billReminderSent: [],
  creditCards: [],
  insurancePolicies: [],
  ...overrides,
});

beforeEach(async () => {
  db = await createTestDb();
});

describe('runDailyCheck', () => {
  it('沒有使用者時 processed 為 0', async () => {
    const sendEmail = vi.fn();
    const summary = await runDailyCheck({
      getDb: () => db, sendEmail, computeUserReport: vi.fn(),
    });
    expect(summary).toEqual({ processed: 0, reportsSent: 0, alertsSent: 0, dividendRemindersSent: 0, priceAlertsSent: 0, billRemindersSent: 0, notProcessed: 0, failures: [] });
  });

  it('reportSchedule=weekly 且今天是週一時寄送報表,並把 lastReportSent 寫回 appState', async () => {
    await createTestUser(db, 'u1');
    const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
    const monday = new Date('2026-08-31T01:00:00Z'); // 2026-08-31 為週一
    vi.useFakeTimers();
    vi.setSystemTime(monday);

    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => baseReport({ reportSchedule: 'weekly' }),
    });

    expect(summary).toEqual({ processed: 1, reportsSent: 1, alertsSent: 0, dividendRemindersSent: 0, priceAlertsSent: 0, billRemindersSent: 0, notProcessed: 0, failures: [] });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].to).toBe('u1@test.local');

    const rows = await appStateStore.getAll(db, 'u1');
    const lastReportSent = rows.find(r => r.id === 'lastReportSent');
    expect((lastReportSent?.data as { value: string }).value).toBe('2026-08-31');
    vi.useRealTimers();
  });

  it('今天已經寄過(lastReportSent = 今天)就不會重複寄送', async () => {
    await createTestUser(db, 'u1');
    const sendEmail = vi.fn();
    const monday = new Date('2026-08-31T01:00:00Z');
    vi.useFakeTimers();
    vi.setSystemTime(monday);

    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => baseReport({ reportSchedule: 'weekly', lastReportSent: '2026-08-31' }),
    });

    expect(summary.reportsSent).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('有質押警示且今天該等級尚未寄過時寄送警示信,並寫回 pledgeAlertLastSent', async () => {
    await createTestUser(db, 'u1');
    const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });

    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => baseReport({
        pledgeAlert: { level: 'danger', platform: '元大', ratio: 150, pledgeData: [{ platform: '元大', ratio: 150, borrowValue: 100, collateralValue: 150 }] },
      }),
    });

    expect(summary.alertsSent).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const rows = await appStateStore.getAll(db, 'u1');
    const pledgeAlertLastSent = rows.find(r => r.id === 'pledgeAlertLastSent');
    expect((pledgeAlertLastSent?.data as { value: Record<string, string> }).value.danger).toBeTruthy();
  });

  it('寫回 pledgeAlertLastSent 時以資料庫最新值為基礎,不蓋掉期間其他裝置寫入的另一等級紀錄', async () => {
    await createTestUser(db, 'u1');
    const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });

    await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => {
        // 讀完報表資料後,另一台裝置寫入了 warning 紀錄(報表結果仍是舊值)
        await appStateStore.create(db, 'u1', 'pledgeAlertLastSent', { id: 'pledgeAlertLastSent', value: { warning: '2026-12-01', danger: '' } });
        return baseReport({
          pledgeAlert: { level: 'danger', platform: '元大', ratio: 120, pledgeData: [] },
        });
      },
    });

    const row = await appStateStore.get(db, 'u1', 'pledgeAlertLastSent');
    const value = (row?.data as { value: Record<string, string> }).value;
    expect(value.warning).toBe('2026-12-01');
    expect(value.danger).toBeTruthy();
  });

  it('沒有 email 的使用者會被跳過,不計入失敗', async () => {
    const db2 = await createTestDb();
    await db2.insert((await import('../db/schema')).users).values({ id: 'no-email' });
    const sendEmail = vi.fn();
    const summary = await runDailyCheck({
      getDb: () => db2, sendEmail, computeUserReport: vi.fn(),
    });
    expect(summary).toEqual({ processed: 1, reportsSent: 0, alertsSent: 0, dividendRemindersSent: 0, priceAlertsSent: 0, billRemindersSent: 0, notProcessed: 0, failures: [] });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('不在 Email 白名單的使用者整個跳過(不計算、不寄信)', async () => {
    await createTestUser(db, 'me');
    await createTestUser(db, 'other');
    const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
    const computeUserReport = vi.fn(async (_db: Db, _userId: string) => baseReport({
      pledgeAlert: { level: 'danger', platform: '元大', ratio: 150, pledgeData: [{ platform: '元大', ratio: 150, borrowValue: 100, collateralValue: 150 }] },
    }));
    const summary = await runDailyCheck({
      getDb: () => db, sendEmail, computeUserReport,
      isRecipientAllowed: e => e === 'me@test.local',
    });
    expect(summary.processed).toBe(1);
    expect(computeUserReport).toHaveBeenCalledTimes(1);
    expect(computeUserReport.mock.calls[0][1]).toBe('me');
    expect(sendEmail.mock.calls.map(c => c[0].to)).toEqual(['me@test.local']);
  });

  it('單一使用者 computeUserReport 拋錯不影響其他使用者,記錄到 failures 並印出 console.error', async () => {
    await createTestUser(db, 'bad');
    await createTestUser(db, 'good');
    const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
    const monday = new Date('2026-08-31T01:00:00Z');
    vi.useFakeTimers();
    vi.setSystemTime(monday);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async (_db, userId) => {
        if (userId === 'bad') throw new Error('quote api down');
        return baseReport({ reportSchedule: 'weekly' });
      },
    });

    expect(summary.processed).toBe(2);
    expect(summary.reportsSent).toBe(1);
    expect(summary.failures).toEqual([{ userId: 'bad', error: 'quote api down' }]);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('bad'), expect.any(Error));
    vi.useRealTimers();
    errorSpy.mockRestore();
  });

  it('reportSchedule=monthly 且今天是 1 號時寄送報表', async () => {
    await createTestUser(db, 'u1');
    const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
    const firstOfMonth = new Date('2026-09-01T01:00:00Z');
    vi.useFakeTimers();
    vi.setSystemTime(firstOfMonth);

    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => baseReport({ reportSchedule: 'monthly' }),
    });

    expect(summary.reportsSent).toBe(1);
    vi.useRealTimers();
  });

  it('reportSchedule=monthly 但今天不是 1 號時不寄送', async () => {
    await createTestUser(db, 'u1');
    const sendEmail = vi.fn();
    const midMonth = new Date('2026-09-15T01:00:00Z');
    vi.useFakeTimers();
    vi.setSystemTime(midMonth);

    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => baseReport({ reportSchedule: 'monthly' }),
    });

    expect(summary.reportsSent).toBe(0);
    vi.useRealTimers();
  });

  it('某一封寄失敗時,其他提醒照常寄出,並記錄失敗', async () => {
    await createTestUser(db, 'u1');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-31T01:00:00Z')); // 週一
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sent: string[] = [];
    const sendEmail = vi.fn(async ({ subject }: { subject: string }) => {
      if (subject.includes('資產報表')) throw new Error('smtp down');
      sent.push(subject);
    });
    const summary = await runDailyCheck({
      getDb: () => db, sendEmail,
      computeUserReport: async () => baseReport({
        reportSchedule: 'weekly',
        pledgeAlert: { level: 'danger', platform: '元大', ratio: 120, pledgeData: [] },
      }),
    });
    vi.useRealTimers();
    errorSpy.mockRestore();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('[緊急]');
    expect(summary).toMatchObject({ reportsSent: 0, alertsSent: 1, failures: [{ userId: 'u1', error: 'smtp down' }] });
  });

  it('「今天」以台灣時間為準:台灣週一清晨(UTC 仍是週日)也會寄週報', async () => {
    await createTestUser(db, 'u1');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-30T22:00:00Z')); // 台灣 8/31(一) 06:00
    const summary = await runDailyCheck({
      getDb: () => db, sendEmail: vi.fn().mockResolvedValue({}),
      computeUserReport: async () => baseReport({ reportSchedule: 'weekly' }),
    });
    vi.useRealTimers();
    expect(summary.reportsSent).toBe(1);
    const row = await appStateStore.get(db, 'u1', 'lastReportSent');
    expect((row?.data as { value: string }).value).toBe('2026-08-31');
  });

  describe('股利', () => {
    const dividendInput = {
      stocks: [{ symbol: '2330.TW', shares: 1000 }], records: [],
      currencies: { '2330.TW': 'TWD' as const }, names: { '2330.TW': '台積電' }, usdToTwd: 32,
    };
    const getUpcomingDividendData = vi.fn().mockResolvedValue({
      announced: { '2330.TW': { exDate: '2026-12-04', dividendPerShare: 7 } }, history: {},
    });

    it('開啟除息提醒:除息前 3 天內寄一次,記錄後隔天不再重複寄', async () => {
      await createTestUser(db, 'u1');
      const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-02T01:00:00Z'));
      const deps = {
        getDb: () => db, sendEmail, getUpcomingDividendData,
        computeUserReport: async () => {
          const rows = await appStateStore.getAll(db, 'u1');
          const sent = (rows.find(r => r.id === 'dividendReminderSent')?.data as { value: string[] } | undefined)?.value ?? [];
          return baseReport({ dividendInput, dividendReminder: true, dividendReminderSent: sent });
        },
      };

      const first = await runDailyCheck(deps);
      expect(first.dividendRemindersSent).toBe(1);
      expect(sendEmail.mock.calls[0][0].subject).toContain('台積電');
      expect(sendEmail.mock.calls[0][0].html).toContain('NT$ 7,000');

      vi.setSystemTime(new Date('2026-12-03T01:00:00Z'));
      const second = await runDailyCheck(deps);
      expect(second.dividendRemindersSent).toBe(0);
      expect(sendEmail).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });

    it('未開啟提醒且不寄報表時,不查除息資料', async () => {
      await createTestUser(db, 'u1');
      const getData = vi.fn();
      const summary = await runDailyCheck({
        getDb: () => db, sendEmail: vi.fn(), getUpcomingDividendData: getData,
        computeUserReport: async () => baseReport({ dividendInput }),
      });
      expect(summary.dividendRemindersSent).toBe(0);
      expect(getData).not.toHaveBeenCalled();
    });

    it('寄報表時附上股利區塊', async () => {
      await createTestUser(db, 'u1');
      const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-30T01:00:00Z')); // 週一
      await runDailyCheck({
        getDb: () => db, sendEmail, getUpcomingDividendData,
        computeUserReport: async () => baseReport({ reportSchedule: 'weekly', dividendInput }),
      });
      expect(sendEmail.mock.calls[0][0].html).toContain('未來 30 天預計');
      vi.useRealTimers();
    });
  });

  describe('到價提醒', () => {
    const payloadWith = (hit: boolean) => {
      const r = baseReport();
      r.reportPayload.stockItems = [{
        symbol: '2330.TW', shortName: '台積電', platform: '元大', shares: 1000, avgCost: 500000,
        currentPrice: 1200, currency: 'TWD', changePercent: 1, marketValueTWD: 1200000, costBasis: 500000,
        unrealizedPnL: 700000, unrealizedPnLPct: 140,
        priceAlert: hit ? { hit: 'above', target: 1100 } : undefined,
      }];
      return r.reportPayload;
    };
    const readSent = async () => {
      const rows = await appStateStore.getAll(db, 'u1');
      return (rows.find(r => r.id === 'priceAlertSent')?.data as { value: string[] } | undefined)?.value ?? [];
    };

    it('開啟時觸發寄一次,持續觸發不重複,離開後再觸發重新通知', async () => {
      await createTestUser(db, 'u1');
      const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
      let hit = true;
      const deps = {
        getDb: () => db, sendEmail,
        computeUserReport: async () => baseReport({ reportPayload: payloadWith(hit), priceAlertEmail: true, priceAlertSent: await readSent() }),
      };

      expect((await runDailyCheck(deps)).priceAlertsSent).toBe(1);
      expect(sendEmail.mock.calls[0][0].subject).toContain('台積電');
      expect((await runDailyCheck(deps)).priceAlertsSent).toBe(0);

      hit = false;
      await runDailyCheck(deps);
      expect(await readSent()).toEqual([]);

      hit = true;
      expect((await runDailyCheck(deps)).priceAlertsSent).toBe(1);
      expect(sendEmail).toHaveBeenCalledTimes(2);
    });

    it('未開啟時不寄', async () => {
      await createTestUser(db, 'u1');
      const sendEmail = vi.fn();
      const s = await runDailyCheck({
        getDb: () => db, sendEmail,
        computeUserReport: async () => baseReport({ reportPayload: payloadWith(true) }),
      });
      expect(s.priceAlertsSent).toBe(0);
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });
  describe('繳費提醒', () => {
    const todayStr = new Date().toISOString().split('T')[0];
    const card = { id: 'c1', name: '御璽卡', bank: '國泰', statementDay: 1, dueDay: Number(todayStr.slice(8, 10)), billAmount: 8000 };
    const readSent = async () => {
      const rows = await appStateStore.getAll(db, 'u1');
      return (rows.find(r => r.id === 'billReminderSent')?.data as { value: string[] } | undefined)?.value ?? [];
    };

    it('開啟時寄一次並記錄,隔天同一期不重複寄', async () => {
      await createTestUser(db, 'u1');
      const sendEmail = vi.fn().mockResolvedValue({ messageId: '1' });
      const deps = {
        getDb: () => db, sendEmail,
        computeUserReport: async () => baseReport({ billReminder: true, creditCards: [card], billReminderSent: await readSent() }),
      };
      expect((await runDailyCheck(deps)).billRemindersSent).toBe(1);
      expect(sendEmail.mock.calls[0][0].subject).toContain('國泰 御璽卡');
      expect(await readSent()).toEqual([`card:c1:${todayStr.slice(0, 7)}`]);
      expect((await runDailyCheck(deps)).billRemindersSent).toBe(0);
      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it('未開啟時不寄', async () => {
      await createTestUser(db, 'u1');
      const sendEmail = vi.fn();
      const s = await runDailyCheck({
        getDb: () => db, sendEmail,
        computeUserReport: async () => baseReport({ creditCards: [card] }),
      });
      expect(s.billRemindersSent).toBe(0);
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });
});

describe('writeAppStateValue', () => {
  it('讀取與寫入之間被其他裝置改過(版本衝突):重讀最新值重算後再寫,不丟失任何一方', async () => {
    await createTestUser(db, 'u1');
    await appStateStore.create(db, 'u1', 'billReminderSent', { id: 'billReminderSent', value: ['a'] });
    let raced = false;
    const racingStore = {
      ...appStateStore,
      update: async (...args: Parameters<typeof appStateStore.update>) => {
        if (!raced) {
          raced = true;
          const cur = await appStateStore.get(db, 'u1', 'billReminderSent');
          await appStateStore.update(db, 'u1', 'billReminderSent', { id: 'billReminderSent', value: ['a', 'b'] }, cur!.version);
        }
        return appStateStore.update(...args);
      },
    };

    await writeAppStateValue(db, 'u1', 'billReminderSent', prev => [...((prev as string[]) ?? []), 'c'], racingStore);

    const row = await appStateStore.get(db, 'u1', 'billReminderSent');
    expect((row?.data as { value: string[] }).value).toEqual(['a', 'b', 'c']);
  });

  it('鍵不存在時建立', async () => {
    await createTestUser(db, 'u1');
    await writeAppStateValue(db, 'u1', 'lastReportSent', () => '2026-12-09');
    const row = await appStateStore.get(db, 'u1', 'lastReportSent');
    expect((row?.data as { value: string }).value).toBe('2026-12-09');
  });
});
