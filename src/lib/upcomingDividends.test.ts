import { describe, it, expect } from 'vitest';
import type { DividendRecord } from '../types';
import {
  parseRocDate, parseTwseExDividends, parseTpexExDividends, nextDividendFor, mergeDividendHistory, projectDividends,
  projectPortfolioDividends, dividendAmountTWD,
} from './upcomingDividends';

const rec = (date: string, dps: number, extra: Partial<DividendRecord> = {}): DividendRecord =>
  ({ id: date, symbol: '0056.TW', date, dividendPerShare: dps, shares: 1000, currency: 'TWD', source: 'auto', type: 'cash', ...extra });

describe('parseRocDate', () => {
  it('民國日期轉西元', () => {
    expect(parseRocDate('1151210')).toBe('2026-12-10');
    expect(parseRocDate('991231')).toBe('2010-12-31');
    expect(parseRocDate('')).toBeNull();
    expect(parseRocDate('abc')).toBeNull();
  });
});

describe('除權除息預告表解析', () => {
  it('證交所:只取含息者,金額空白為 null,同代號取最早', () => {
    const m = parseTwseExDividends([
      { Date: '1151210', Code: '2330', Exdividend: '息', CashDividend: '7.000001' },
      { Date: '1151221', Code: '00713', Exdividend: '息', CashDividend: '' },
      { Date: '1151215', Code: '1234', Exdividend: '權', CashDividend: '' },
      { Date: '1160110', Code: '2330', Exdividend: '息', CashDividend: '8' },
    ]);
    expect(m.get('2330')).toEqual({ exDate: '2026-12-10', dividendPerShare: 7.000001 });
    expect(m.get('00713')).toEqual({ exDate: '2026-12-21', dividendPerShare: null });
    expect(m.has('1234')).toBe(false);
  });

  it('櫃買中心', () => {
    const m = parseTpexExDividends([
      { ExRrightsExDividendDate: '1151124', SecuritiesCompanyCode: '6523', ExRrightsExDividend: '除息', CashDividend: '4.00000000' },
      { ExRrightsExDividendDate: '1151124', SecuritiesCompanyCode: '9999', ExRrightsExDividend: '除權', CashDividend: '0.00000000' },
    ]);
    expect(m.get('6523')).toEqual({ exDate: '2026-11-24', dividendPerShare: 4 });
    expect(m.has('9999')).toBe(false);
  });
});

describe('nextDividendFor', () => {
  const today = '2026-12-02';
  const history = [rec('2025-10-23', 0.866), rec('2026-01-22', 0.866), rec('2026-07-21', 1.35), rec('2026-10-22', 1.72)];

  it('有公告用公告,金額 = 每股 × 目前股數', () => {
    const n = nextDividendFor('0056.TW', 2000, 'TWD', history, { exDate: '2026-12-10', dividendPerShare: 1.8 }, today);
    expect(n).toMatchObject({ exDate: '2026-12-10', dividendPerShare: 1.8, amount: 3600, status: 'announced' });
  });

  it('公告未含金額時以最近一次每股配息估', () => {
    const n = nextDividendFor('0056.TW', 1000, 'TWD', history, { exDate: '2026-12-10', dividendPerShare: null }, today);
    expect(n).toMatchObject({ dividendPerShare: 1.72, amount: 1720, status: 'announced' });
  });

  it('公告已過期則改用推估', () => {
    const n = nextDividendFor('0056.TW', 1000, 'TWD', history, { exDate: '2026-11-01', dividendPerShare: 2 }, today);
    expect(n).toMatchObject({ exDate: '2027-01-22', status: 'estimated', dividendPerShare: 1.72 });
  });

  it('推估:跳過今年同月已除息者', () => {
    // 2025-12-20 推到 2026-12-20,但 2026-12 已除息過 → 改取明年 12 月
    const n = nextDividendFor('0056.TW', 1000, 'TWD', [rec('2025-12-20', 1), rec('2026-12-01', 1.1)], undefined, today);
    expect(n).toMatchObject({ exDate: '2027-12-01', dividendPerShare: 1.1, amount: 1100 });
  });

  it('無紀錄也無公告回傳 null', () => {
    expect(nextDividendFor('0056.TW', 1000, 'TWD', [], undefined, today)).toBeNull();
  });

  it('剛買進、自己沒有股利紀錄時,用市場除息資料推估(0050 一年兩次)', () => {
    const market = [{ date: '2026-01-22', dividendPerShare: 1 }, { date: '2026-07-21', dividendPerShare: 0.6 }];
    const n = nextDividendFor('0050.TW', 4000, 'TWD', mergeDividendHistory('0050.TW', market, []), undefined, today);
    // 半年配:金額取去年同期(1 月 1 元),而非最近一次(7 月 0.6 元)
    expect(n).toMatchObject({ exDate: '2027-01-22', dividendPerShare: 1, amount: 4000, status: 'estimated' });
  });

  it('公告但無任何金額資訊時 amount 為 null', () => {
    const n = nextDividendFor('VOO', 10, 'USD', [], { exDate: '2026-12-20', dividendPerShare: null }, today);
    expect(n).toMatchObject({ amount: null, dividendPerShare: null, currency: 'USD' });
  });
});

describe('mergeDividendHistory', () => {
  it('合併市場資料與自己的紀錄,同日以市場為準,排除其他代號與股票股利', () => {
    const merged = mergeDividendHistory('0056.TW', [{ date: '2026-07-21', dividendPerShare: 1.35 }], [
      rec('2026-07-21', 9),
      rec('2026-04-23', 1),
      rec('2026-01-22', 1, { type: 'stock' }),
      rec('2026-03-01', 5, { symbol: '2330.TW' }),
    ]);
    expect(merged).toEqual([
      { date: '2026-04-23', dividendPerShare: 1 },
      { date: '2026-07-21', dividendPerShare: 1.35 },
    ]);
  });
});

describe('projectDividends', () => {
  const today = '2026-12-02';
  const market0050 = [
    { date: '2025-01-17', dividendPerShare: 0.675 },
    { date: '2025-07-21', dividendPerShare: 0.36 },
    { date: '2026-01-22', dividendPerShare: 1 },
    { date: '2026-07-21', dividendPerShare: 0.6 },
  ];

  it('0050 半年配:未來 24 個月推出 1 月、7 月各期,金額取去年同期 × 目前股數', () => {
    const list = projectDividends('0050.TW', 1000, 'TWD', market0050, undefined, today, 24);
    expect(list.map(n => [n.exDate, n.dividendPerShare, n.amount])).toEqual([
      ['2027-01-22', 1, 1000],
      ['2027-07-21', 0.6, 600],
      ['2028-01-22', 1, 1000],
      ['2028-07-21', 0.6, 600],
    ]);
  });

  it('已公告者取代同期推估', () => {
    const list = projectDividends('0050.TW', 1000, 'TWD', market0050, { exDate: '2027-01-20', dividendPerShare: 1.2 }, today, 12);
    expect(list.map(n => [n.exDate, n.status, n.dividendPerShare])).toEqual([
      ['2027-01-20', 'announced', 1.2],
      ['2027-07-21', 'estimated', 0.6],
    ]);
  });

  it('沒持股不推估', () => {
    expect(projectDividends('0050.TW', 0, 'TWD', market0050, undefined, today, 24)).toEqual([]);
  });
});

describe('projectPortfolioDividends', () => {
  it('同代號各證券戶股數加總,依日期排序,只含 horizon 內', () => {
    const list = projectPortfolioDividends(
      [{ symbol: '0050.TW', shares: 1000 }, { symbol: '0050.TW', shares: 500 }, { symbol: 'VOO', shares: 10 }],
      s => (s === 'VOO' ? 'USD' : 'TWD'),
      [],
      {
        announced: { 'VOO': { exDate: '2026-12-20', dividendPerShare: null } },
        history: {
          '0050.TW': [{ date: '2026-01-22', dividendPerShare: 1 }, { date: '2026-07-21', dividendPerShare: 0.6 }],
          'VOO': [{ date: '2026-09-28', dividendPerShare: 1.8 }],
        },
      },
      '2026-12-02', 2,
    );
    expect(list.map(n => [n.symbol, n.exDate, n.amount])).toEqual([
      ['VOO', '2026-12-20', 18],
      ['0050.TW', '2027-01-22', 1500],
    ]);
    expect(dividendAmountTWD(list[0], 30)).toBe(540);
  });
});
