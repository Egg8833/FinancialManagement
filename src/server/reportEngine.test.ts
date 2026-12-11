import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../lib/quoteService', () => ({
  getQuotes: vi.fn(),
}));

// entityStore.ts -> apiHelpers.ts imports ../auth (next-auth), which fails to resolve
// under vitest's module graph; mock it out as entityStore.test.ts already does.
vi.mock('../auth', () => ({
  auth: vi.fn(),
}));

import { createTestDb, createTestUser } from '../db/testDb';
import type { Db } from '../db/client';
import { assets, liabilities, appState } from '../db/schema';
import { createEntityStore } from './entityStore';
import { getQuotes } from '../lib/quoteService';
import { computeUserReport, computeUserSnapshot, prefetchAllQuotes } from './reportEngine';

const assetsStore = createEntityStore(assets);
const liabilitiesStore = createEntityStore(liabilities);
const appStateStore = createEntityStore(appState);

let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, 'u1');
  vi.mocked(getQuotes).mockReset();
});

describe('computeUserReport', () => {
  it('沒有任何資產/負債/股票時,回傳全 0 的報表且無質押警示', async () => {
    const result = await computeUserReport(db, 'u1');
    expect(result.reportPayload.totalAssets).toBe(0);
    expect(result.reportPayload.totalLiabilities).toBe(0);
    expect(result.pledgeAlert).toBeNull();
    expect(result.reportSchedule).toBe('none');
    expect(result.lastReportSent).toBe('');
  });

  it('組合資產、負債、股票市值、質押警示,結果與前端計算一致', async () => {
    await assetsStore.create(db, 'u1', 'investment', {
      id: 'investment', title: '投資', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [],
    });
    await liabilitiesStore.create(db, 'u1', 'l1', {
      id: 'l1', name: '房貸', description: '', amount: 2000000, updatedAt: '', icon: 'building',
    });
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems',
      value: [{ id: 'st1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, platform: '元大' }],
    });
    await appStateStore.create(db, 'u1', 'stakingItems', {
      id: 'stakingItems',
      value: [{ id: 's1', name: '借款A', protocol: '元大', amount: 1000000, value: 1000000, apy: 2.5, stakingType: 'borrow' }],
    });
    await appStateStore.create(db, 'u1', 'fxRates', { id: 'fxRates', value: { USD: 32 } });
    await appStateStore.create(db, 'u1', 'reportSchedule', { id: 'reportSchedule', value: 'weekly' });
    await appStateStore.create(db, 'u1', 'enablePledgeTracking', { id: 'enablePledgeTracking', value: true });

    vi.mocked(getQuotes).mockResolvedValue({
      data: { '2330.TW': { price: 1500, changePercent: 1, currency: 'TWD', shortName: '台積電' } },
      stale: false,
    });

    const result = await computeUserReport(db, 'u1');

    // 股票市值 1000 * 1500 = 1,500,000,投資分類附加「自動化股票投資」
    expect(result.reportPayload.totalAssets).toBe(1_500_000);
    // 負債 = 房貸 2,000,000 + 質押借款 1,000,000
    expect(result.reportPayload.totalLiabilities).toBe(3_000_000);
    expect(result.reportSchedule).toBe('weekly');
    // 擔保品市值 1,500,000 / 借款 1,000,000 * 100 = 150%,落在 130%~166% 警戒區 → warning
    expect(result.pledgeAlert).toMatchObject({ level: 'warning', platform: '元大', ratio: 150 });
  });

  it('質押追蹤已固定開啟:即使雲端沒有 enablePledgeTracking 設定,維持率落入警戒區仍回傳 pledgeAlert', async () => {
    await assetsStore.create(db, 'u1', 'investment', {
      id: 'investment', title: '投資', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [],
    });
    await liabilitiesStore.create(db, 'u1', 'l1', {
      id: 'l1', name: '房貸', description: '', amount: 2000000, updatedAt: '', icon: 'building',
    });
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems',
      value: [{ id: 'st1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, platform: '元大' }],
    });
    await appStateStore.create(db, 'u1', 'stakingItems', {
      id: 'stakingItems',
      value: [{ id: 's1', name: '借款A', protocol: '元大', amount: 1000000, value: 1000000, apy: 2.5, stakingType: 'borrow' }],
    });
    await appStateStore.create(db, 'u1', 'fxRates', { id: 'fxRates', value: { USD: 32 } });
    await appStateStore.create(db, 'u1', 'reportSchedule', { id: 'reportSchedule', value: 'weekly' });
    // enablePledgeTracking 未設定(前端已固定開啟、不再寫入此鍵)

    vi.mocked(getQuotes).mockResolvedValue({
      data: { '2330.TW': { price: 1500, changePercent: 1, currency: 'TWD', shortName: '台積電' } },
      stale: false,
    });

    const result = await computeUserReport(db, 'u1');

    // 維持率 150% 落在警戒區 → warning,與前端行為一致(SettingsContext enablePledgeTracking 固定為 true)
    expect(result.pledgeAlert).toMatchObject({ level: 'warning', platform: '元大', ratio: 150 });
    // 報表本身的質押資料同樣包含該平台
    expect(result.reportPayload.pledgeRatioData).toEqual([
      expect.objectContaining({ platform: '元大', ratio: 150 }),
    ]);
  });

  it('質押警示附上各平台的追繳價與股票名稱', async () => {
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems',
      value: [{ id: 'st1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, platform: '元大' }],
    });
    await appStateStore.create(db, 'u1', 'stakingItems', {
      id: 'stakingItems',
      value: [{ id: 's1', name: '借款A', protocol: '元大', amount: 1000000, value: 1000000, apy: 2.5 }],
    });
    vi.mocked(getQuotes).mockResolvedValue({
      data: { '2330.TW': { price: 1500, changePercent: 1, currency: 'TWD', shortName: '台積電' } }, stale: false,
    });
    const { pledgeAlert } = await computeUserReport(db, 'u1');
    expect(pledgeAlert?.pledgeData[0].callPrices).toEqual({
      dropPct: expect.closeTo(13.33, 1),
      holdings: [{ symbol: '2330.TW', name: '台積電', price: 1500, callPrice: expect.closeTo(1300) }],
    });
  });

  it('查不到報價的持股以成本計市值、損益為 0,與總資產一致', async () => {
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems', value: [{ id: 'st1', symbol: '2330.TW', shares: 1000, avgCost: 500000 }],
    });
    vi.mocked(getQuotes).mockResolvedValue({ data: {}, stale: false });
    const { reportPayload } = await computeUserReport(db, 'u1');
    expect(reportPayload.stockItems[0]).toMatchObject({ marketValueTWD: 500000, unrealizedPnL: 0, unrealizedPnLPct: 0 });
  });

  it('已還清的質押、信貸不計入負債、每月支出與質押警示', async () => {
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems',
      value: [{ id: 'st1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, platform: '元大' }],
    });
    await appStateStore.create(db, 'u1', 'stakingItems', {
      id: 'stakingItems',
      value: [{
        id: 's1', name: '借款A', protocol: '元大', amount: 1000000, value: 0, apy: 2.5, stakingType: 'borrow',
        closedDate: '2026-07-01', repayments: [{ id: 'r', date: '2026-07-01', amount: 1000000, final: true }],
      }],
    });
    await appStateStore.create(db, 'u1', 'loans', {
      id: 'loans',
      value: [{
        id: 'l1', name: '信貸', bank: '國泰', principal: 300000, interestRate: 3, monthlyPayment: 9000,
        paymentDay: 10, remainingPeriods: 30, loanType: 'installment', originalPeriods: 60, closedDate: '2026-06-01',
      }],
    });
    vi.mocked(getQuotes).mockResolvedValue({
      data: { '2330.TW': { price: 1500, changePercent: 1, currency: 'TWD', shortName: '台積電' } },
      stale: false,
    });

    const result = await computeUserReport(db, 'u1');
    expect(result.pledgeAlert).toBeNull();
    expect(result.reportPayload.totalLiabilities).toBe(0);
    expect(result.reportPayload.totalMonthlyExpense).toBe(0);
    expect(result.reportPayload.loans).toEqual([]);
  });

  it('當月一次性收支與股利紀錄計入每月收入/支出', async () => {
    const now = new Date();
    const y = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric' }).format(now));
    const m = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', month: 'numeric' }).format(now));
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    await appStateStore.create(db, 'u1', 'annualEntries', {
      id: 'annualEntries',
      value: [
        { id: 'b', year: y, month: m, name: '年終', amount: 50000, category: 'bonus' },
        { id: 't', year: y, month: m, name: '旅遊', amount: 30000, category: 'travel' },
      ],
    });
    await appStateStore.create(db, 'u1', 'dividendRecords', {
      id: 'dividendRecords',
      value: [{ id: 'd', symbol: '0050.TW', date: `${ym}-01`, dividendPerShare: 1, shares: 4000, currency: 'TWD', source: 'auto', type: 'cash' }],
    });
    const result = await computeUserReport(db, 'u1');
    expect(result.reportPayload.totalMonthlyIncome).toBe(54000);
    expect(result.reportPayload.totalMonthlyExpense).toBe(30000);
  });

  it('沒有持股時完全不呼叫 getQuotes', async () => {
    await computeUserReport(db, 'u1');
    expect(getQuotes).not.toHaveBeenCalled();
  });
});

describe('computeUserSnapshot', () => {
  it('沒有資產資料時回傳 null', async () => {
    expect(await computeUserSnapshot(db, 'u1', { date: '2026-12-02', history: [] })).toBeNull();
  });

  it('以指定日期建立快照,含資產、個股與當月支出細項', async () => {
    await assetsStore.create(db, 'u1', 'liquid', {
      id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt: '',
      items: [{ id: 'a1', name: '活存', amount: 100000 }],
    });
    // 股票市值併入「投資」類別(與前端 buildCombinedAssets 一致)
    await assetsStore.create(db, 'u1', 'investment', {
      id: 'investment', title: '投資', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [],
    });
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems', value: [{ id: 's1', symbol: '0050.TW', shares: 1000, avgCost: 50000 }],
    });
    await appStateStore.create(db, 'u1', 'cashflowTemplate', {
      id: 'cashflowTemplate',
      value: {
        income: [{ id: 'i1', name: '薪水', amount: 60000, category: 'General', isRecurring: true }],
        expense: [{ id: 'e1', name: '房租', amount: 20000, category: 'General', isRecurring: true }],
      },
    });
    vi.mocked(getQuotes).mockResolvedValue({ data: {
      '0050.TW': { price: 100, changePercent: 1, currency: 'TWD' },
      '^TWII': { price: 23000, changePercent: 0.5, change: 114.43, currency: 'TWD' },
    } } as never);

    const snap = (await computeUserSnapshot(db, 'u1', { date: '2026-12-02', history: [] }))!;

    expect(snap.date).toBe('2026-12-02');
    expect(snap.totalAssets).toBe(200000);
    expect(snap.liquid).toBe(100000);
    expect(snap.detail?.as.find(l => l.k === 'a1')?.a).toBe(100000);
    expect(snap.detail?.st).toEqual([{ k: 's1', n: '0050', a: 100000 }]);
    expect(snap.detail?.ex).toEqual([{ k: 'e1', n: '房租', a: 20000 }]);
    expect(snap.detail?.inc).toBe(60000);
    // 大盤指數:查得到的才記錄
    expect(snap.market).toEqual([{ s: '^TWII', c: 23000, d: 114.43 }]);
  });

  it('大盤報價查詢失敗時仍建立快照(不含 market)', async () => {
    await assetsStore.create(db, 'u1', 'liquid', {
      id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt: '',
      items: [{ id: 'a1', name: '活存', amount: 1000 }],
    });
    vi.mocked(getQuotes).mockRejectedValue(new Error('yahoo down'));
    const snap = await computeUserSnapshot(db, 'u1', { date: '2026-12-02', history: [] });
    expect(snap?.totalAssets).toBe(1000);
    expect(snap && 'market' in snap).toBe(false);
  });
});

describe('prefetchAllQuotes', () => {
  it('收集所有人的持股代號,去重、略過無效代號後一次查詢', async () => {
    await createTestUser(db, 'u2');
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems', value: [{ symbol: '0050.TW' }, { symbol: 'AAPL' }, { symbol: 'bad symbol!' }],
    });
    await appStateStore.create(db, 'u2', 'stockItems', { id: 'stockItems', value: [{ symbol: 'AAPL' }, { symbol: '2330.TW' }] });
    await appStateStore.create(db, 'u2', 'loans', { id: 'loans', value: [{ symbol: 'NOT_A_STOCK' }] });
    vi.mocked(getQuotes).mockImplementation(async (syms: string[]) =>
      ({ data: Object.fromEntries(syms.map(s => [s, { price: 1, changePercent: 0, currency: 'TWD' }])), stale: false }));

    const quotes = await prefetchAllQuotes(db);

    expect(getQuotes).toHaveBeenCalledTimes(1);
    // 大盤指數也一併預抓(每日快照要記錄)
    expect(vi.mocked(getQuotes).mock.calls[0][0]).toEqual(['0050.TW', '2330.TW', 'AAPL', '^GSPC', '^IXIC', '^SOX', '^TWII']);
    expect(Object.keys(quotes).sort()).toEqual(['0050.TW', '2330.TW', 'AAPL', '^GSPC', '^IXIC', '^SOX', '^TWII']);
  });

  it('超過 100 檔時分批查詢,某批失敗不影響其他批', async () => {
    const value = Array.from({ length: 150 }, (_, i) => ({ symbol: `${String(1000 + i)}.TW` }));
    await appStateStore.create(db, 'u1', 'stockItems', { id: 'stockItems', value });
    let call = 0;
    vi.mocked(getQuotes).mockImplementation(async (syms: string[]) => {
      call++;
      if (call === 1) throw new Error('rate limited');
      return { data: Object.fromEntries(syms.map(s => [s, { price: 1, changePercent: 0, currency: 'TWD' }])), stale: false };
    });

    const quotes = await prefetchAllQuotes(db);

    expect(getQuotes).toHaveBeenCalledTimes(2);
    // 150 檔持股 + 4 個大盤指數
    expect(vi.mocked(getQuotes).mock.calls.map(c => c[0].length)).toEqual([100, 54]);
    expect(Object.keys(quotes)).toHaveLength(54);
  });

  it('計算快照時已有預抓報價就不再個別查詢', async () => {
    await assetsStore.create(db, 'u1', 'investment', {
      id: 'investment', title: '投資', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [],
    });
    await appStateStore.create(db, 'u1', 'stockItems', {
      id: 'stockItems', value: [{ id: 's1', symbol: '0050.TW', shares: 10, avgCost: 100 }],
    });
    const snap = await computeUserSnapshot(db, 'u1', {
      date: '2026-12-02', history: [], quotes: {
        '0050.TW': { price: 50, changePercent: 0, currency: 'TWD' },
        '^TWII': { price: 23000, changePercent: 0, currency: 'TWD' },
        '^GSPC': { price: 6000, changePercent: 0, currency: 'USD' },
        '^IXIC': { price: 20000, changePercent: 0, currency: 'USD' },
        '^SOX': { price: 5000, changePercent: 0, currency: 'USD' },
      },
    });
    expect(getQuotes).not.toHaveBeenCalled();
    expect(snap?.totalAssets).toBe(500);
    expect(snap?.market?.map(m => m.s)).toEqual(['^TWII', '^GSPC', '^IXIC', '^SOX']);
  });
});
