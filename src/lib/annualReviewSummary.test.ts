import { describe, it, expect } from 'vitest';
import { buildShareImageInput, reviewHighlights, type ReviewSummary } from './annualReviewSummary';
import { MASK } from './moneyFormat';

const base: ReviewSummary = {
  year: 2026,
  nw: {
    start: 1_000_000, startDate: '2025-12-31', end: 1_200_000, endDate: '2026-12-07',
    delta: 200_000, pct: 20, monthly: [], bestMonth: { month: 3, delta: 50_000 }, worstMonth: null,
  },
  cf: { months: 12, estimatedMonths: 0, income: 1_000_000, expense: 700_000, net: 300_000, savingsRate: 30, monthly: [], topExpenseCategories: [] },
  div: { total: 12_000, count: 4, bySymbol: [{ symbol: '0050.TW', amount: 8_000 }] },
  realized: { total: -5_000, trades: [{ symbol: '2330.TW', profit: -5_000, date: '2026-05-01', estimated: false }] },
  winners: [{ id: 'a', symbol: '2330.TW', pct: 35.2, profitTWD: 100_000, basis: 'year-start' }],
  goals: { total: 3, done: 1 },
  healthChange: { from: 60, to: 72 },
};

describe('reviewHighlights', () => {
  it('列出成長率、最佳月份、儲蓄率、股利、最佳持股、目標、健康分數', () => {
    expect(reviewHighlights(base, true)).toEqual([
      '淨資產成長 +20.0%',
      '3 月是淨資產增加最多的月份',
      '儲蓄率 30%,超過建議的 20%',
      '全年領到 4 筆現金股利,最多來自 0050',
      '表現最好的持股是 2330(+35.2%)',
      '已達成 1 個財務目標',
      '財務健康分數從 60 進步到 72',
    ]);
  });

  it('無法算成長率時顯示金額,隱藏金額時遮罩', () => {
    const s = { ...base, nw: { ...base.nw!, pct: null } };
    expect(reviewHighlights(s, true)[0]).toBe('淨資產成長 NT$200,000');
    expect(reviewHighlights(s, false)[0]).toBe(`淨資產成長 ${MASK}`);
  });

  it('沒有亮點時回傳空陣列', () => {
    const empty: ReviewSummary = {
      ...base, nw: null, cf: { ...base.cf, savingsRate: 10 }, div: { total: 0, count: 0, bySymbol: [] },
      winners: [], goals: { total: 0, done: 0 }, healthChange: null,
    };
    expect(reviewHighlights(empty, true)).toEqual([]);
  });
});

describe('buildShareImageInput', () => {
  it('有淨資產時主標為成長率,亮點略過第一句且最多 3 句', () => {
    const img = buildShareImageInput(base, true);
    expect(img).toMatchObject({ year: 2026, headline: '淨資產成長', headlineValue: '+20.0%', headlineTone: 'up', subline: 'NT$1,000,000 → NT$1,200,000' });
    expect(img.stats.map(s => s.value)).toEqual(['30.0%', 'NT$300,000', 'NT$12,000', '−NT$5,000', '2330 +35.2%', '1 / 3 達成']);
    expect(img.highlights).toEqual(reviewHighlights(base, true).slice(1, 4));
  });

  it('隱藏金額時不出現任何金額', () => {
    const img = buildShareImageInput(base, false);
    expect(img.subline).toBeUndefined();
    expect(JSON.stringify(img)).not.toMatch(/NT\$|\d{1,3},\d{3}/);
    expect(img.stats.find(s => s.label === '現金股利')!.value).toBe('4 筆');
    expect(img.stats.find(s => s.label === '已實現損益')!.value).toBe('1 筆');
  });

  it('沒有淨資產資料時主標改用儲蓄率,第一格改放全年收入', () => {
    const img = buildShareImageInput({ ...base, nw: null }, true);
    expect(img).toMatchObject({ headline: '全年儲蓄率', headlineValue: '30.0%', subline: '統計 12 個月的收入與支出' });
    expect(img.stats[0]).toEqual({ label: '全年收入', value: 'NT$1,000,000' });
  });
});
