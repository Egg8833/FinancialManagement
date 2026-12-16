import { describe, it, expect } from 'vitest';
import { calculateHealthScore, spansRuleChange, type HealthScoreInput } from './healthScore';

const base: HealthScoreInput = {
  totalMonthlyIncome: 100_000,
  totalMonthlyExpense: 70_000,
  monthlyNetCashFlow: 30_000,
  totalAssets: 3_000_000,
  totalLiabilities: 600_000,
  liquidAssets: 500_000,
  investmentAssets: 1_200_000,
  snapshots: [],
};

describe('calculateHealthScore', () => {
  it('回傳 totalScore 在 0–100 之間', () => {
    const r = calculateHealthScore(base);
    expect(r.totalScore).toBeGreaterThanOrEqual(0);
    expect(r.totalScore).toBeLessThanOrEqual(100);
  });

  it('回傳 5 個 metrics(儲蓄率與現金流已合併)', () => {
    expect(calculateHealthScore(base).metrics).toHaveLength(5);
  });

  it('grade 值在允許範圍內', () => {
    const grade = calculateHealthScore(base).grade;
    expect(['優秀', '良好', '普通', '警示', '危險']).toContain(grade);
  });

  it('儲蓄率 30% → savings score = 100', () => {
    const r = calculateHealthScore({ ...base, monthlyNetCashFlow: 30_000, totalMonthlyIncome: 100_000 });
    expect(r.metrics.find(m => m.key === 'savings')!.score).toBe(100);
  });

  it('儲蓄率負值 → savings score = 0', () => {
    const r = calculateHealthScore({ ...base, monthlyNetCashFlow: -1 });
    expect(r.metrics.find(m => m.key === 'savings')!.score).toBe(0);
  });

  it('負債比率 20% → debt score = 100', () => {
    const r = calculateHealthScore({ ...base, totalLiabilities: 600_000, totalAssets: 3_000_000 });
    expect(r.metrics.find(m => m.key === 'debt')!.score).toBe(100);
  });

  it('負債比率 90%+ → debt score = 0;70% 不再直接 0 分', () => {
    const debt = (l: number) => calculateHealthScore({ ...base, totalLiabilities: l, totalAssets: 3_000_000 })
      .metrics.find(m => m.key === 'debt')!.score;
    expect(debt(2_700_000)).toBe(0);
    expect(debt(2_100_000)).toBe(33);
  });

  it('負債同時看還款負擔:剛買房(負債比 80%)但月付只占收入 20%,不會是 0 分', () => {
    const r = calculateHealthScore({
      ...base, totalLiabilities: 2_400_000, totalAssets: 3_000_000, monthlyDebtPayment: 20_000,
    });
    // 負債比 80% → 17 分;還款負擔 20% → 100 分;各半 → 58~59
    expect(r.metrics.find(m => m.key === 'debt')!.score).toBe(Math.round((17 + 100) / 2));
  });

  it('還貸款本金算回儲蓄率', () => {
    const r = calculateHealthScore({ ...base, monthlyNetCashFlow: 10_000, monthlyPrincipalRepaid: 20_000 });
    const m = r.metrics.find(x => x.key === 'savings')!;
    expect(m.rawValue).toBeCloseTo(0.3);
    expect(m.score).toBe(100);
  });

  it('緊急預備金 6 個月 → liquidity score = 100', () => {
    const r = calculateHealthScore({ ...base, liquidAssets: 6 * 70_000, totalMonthlyExpense: 70_000 });
    expect(r.metrics.find(m => m.key === 'liquidity')!.score).toBe(100);
  });

  it('連續 3 月淨資產上升 → growth score = 100', () => {
    const snapshots = [
      { netWorth: 800_000 },
      { netWorth: 900_000 },
      { netWorth: 1_000_000 },
    ];
    const r = calculateHealthScore({ ...base, snapshots });
    expect(r.metrics.find(m => m.key === 'growth')!.score).toBe(100);
  });

  it('連續 3 月淨資產下降 → growth score = 0', () => {
    const snapshots = [
      { netWorth: 1_000_000 },
      { netWorth: 900_000 },
      { netWorth: 800_000 },
    ];
    const r = calculateHealthScore({ ...base, snapshots });
    expect(r.metrics.find(m => m.key === 'growth')!.score).toBe(0);
  });

  it('淨資產持平（無漲無跌）→ growth score = 50', () => {
    const snapshots = [
      { netWorth: 1_000_000 },
      { netWorth: 1_000_000 },
      { netWorth: 1_000_000 },
    ];
    const r = calculateHealthScore({ ...base, snapshots });
    expect(r.metrics.find(m => m.key === 'growth')!.score).toBe(50);
  });

  it('完美輸入 → grade 為 優秀', () => {
    const r = calculateHealthScore({
      totalMonthlyIncome: 100_000,
      totalMonthlyExpense: 50_000,
      monthlyNetCashFlow: 50_000,
      totalAssets: 10_000_000,
      totalLiabilities: 500_000,
      liquidAssets: 3_000_000,
      investmentAssets: 5_000_000,
      snapshots: [
        { netWorth: 8_400_000 },
        { netWorth: 8_950_000 },
        { netWorth: 9_500_000 },
      ],
    });
    expect(r.grade).toBe('優秀');
  });

  it('成長趨勢以每月最後一筆比較,不是最近 3 天', async () => {
    const { monthEndSnapshots } = await import('./healthScore');
    const snaps = [
      { date: '2026-10-31', netWorth: 100 },
      { date: '2026-11-15', netWorth: 90 },
      { date: '2026-11-30', netWorth: 110 },
      { date: '2026-12-05', netWorth: 130 },
      { date: '2026-12-06', netWorth: 120 },
      { date: '2026-12-07', netWorth: 125 },
    ];
    expect(monthEndSnapshots(snaps).map(s => s.date)).toEqual(['2026-10-31', '2026-11-30', '2026-12-07']);
    // 最近 3 天是先跌後漲(會給 50 分),但 10、11、12 月月底持續上升 → 100 分
    const r = calculateHealthScore({ ...base, snapshots: snaps });
    expect(r.metrics.find(m => m.key === 'growth')!.score).toBe(100);
  });
});

describe('淨資產趨勢的建議文字', () => {
  const growth = (values: number[]) => calculateHealthScore({
    totalMonthlyIncome: 100_000, totalMonthlyExpense: 70_000, monthlyNetCashFlow: 30_000,
    totalAssets: 1_000_000, totalLiabilities: 0, liquidAssets: 420_000, investmentAssets: 400_000,
    snapshots: values.map((netWorth, i) => ({ netWorth, date: `2026-0${i + 1}-28` })),
  }).metrics.find(m => m.key === 'growth')!;

  it('紀錄不到兩個月:說明還在累積,不能說成下降', () => {
    for (const values of [[], [100]]) {
      expect(growth(values).advice).not.toContain('下降');
      expect(growth(values).advice).toContain('累積');
    }
  });

  it('有漲有跌不算下降趨勢', () => {
    expect(growth([100, 120, 110]).advice).not.toContain('下降');
  });

  it('連續下降才提示下降趨勢;持續上升沒有建議', () => {
    expect(growth([120, 110, 100]).advice).toContain('下降');
    expect(growth([100, 110, 120]).advice).toBe('');
  });
});

describe('資料不足時不評分', () => {
  it('收入、支出、資產都沒填時列出缺少的項目', () => {
    const r = calculateHealthScore({
      totalMonthlyIncome: 0, totalMonthlyExpense: 0, monthlyNetCashFlow: 0,
      totalAssets: 0, totalLiabilities: 0, liquidAssets: 0, investmentAssets: 0, snapshots: [],
    });
    expect(r.missing).toEqual(['資產', '每月收入', '每月支出']);
  });
  it('三項都有資料時可以評分', () => {
    expect(calculateHealthScore(base).missing).toEqual([]);
    // 只填 1 筆支出:儲蓄率虛高,先請使用者多填幾筆
    expect(calculateHealthScore({ ...base, expenseItemCount: 1 }).missing).toEqual(['更多支出項目']);
    expect(calculateHealthScore({ ...base, expenseItemCount: 3 }).missing).toEqual([]);
  });
});

describe('投資比率:占比過高與單一個股集中', () => {
  // 總資產 300 萬;用 investmentAssets 調整投資占比
  const inv = (over: Partial<HealthScoreInput>) =>
    calculateHealthScore({ ...base, ...over }).metrics.find(m => m.key === 'investment')!;
  const stock = (valueTWD: number) => ({ name: '台積電', valueTWD });

  it('投資占 40%~80% 滿分,超過 80% 開始扣,100% 剩 50 分', () => {
    expect(inv({ investmentAssets: 1_200_000 }).score).toBe(100);
    expect(inv({ investmentAssets: 2_400_000 }).score).toBe(100);
    expect(inv({ investmentAssets: 2_700_000 }).score).toBe(75);
    expect(inv({ investmentAssets: 3_000_000 }).score).toBe(50);
  });

  it('占比過高時說明原因,不會叫人再增加投資', () => {
    const m = inv({ investmentAssets: 2_700_000 });
    expect(m.advice).toContain('投資占金融資產 90%');
    expect(m.advice).not.toContain('增加');
  });

  it('單一個股占投資 30% 以內不扣分,80% 以上 0 分', () => {
    expect(inv({ topStock: stock(360_000) }).score).toBe(100);
    expect(inv({ topStock: stock(660_000) }).score).toBe(50);
    expect(inv({ topStock: stock(960_000) }).score).toBe(0);
    expect(inv({ topStock: stock(1_200_000) }).score).toBe(0);
  });

  it('個股過度集中時,建議寫出是哪一檔、占多少', () => {
    expect(inv({ topStock: stock(660_000) }).advice).toContain('台積電占投資 55%');
    expect(inv({ topStock: stock(360_000) }).advice).toBe('');
  });

  it('兩個問題同時存在時取較低的分數,不重複扣', () => {
    const m = inv({ investmentAssets: 2_700_000, topStock: stock(2_700_000 * 0.55) });
    expect(m.score).toBe(50);
    expect(m.advice).toContain('台積電占投資 55%');
    expect(m.advice).toContain('投資占金融資產 90%');
  });

  it('沒有個股、沒有過度集中的人分數不變', () => {
    expect(calculateHealthScore(base).totalScore).toBe(calculateHealthScore({ ...base, topStock: null }).totalScore);
    expect(inv({ investmentAssets: 600_000 }).score).toBe(50);
    expect(inv({ investmentAssets: 0, topStock: null }).score).toBe(0);
  });
});

describe('評分標準的說法', () => {
  it('儲蓄率與預備金同時寫出最低與理想標準,名稱統一為緊急預備金', () => {
    const m = calculateHealthScore(base).metrics;
    expect(m.find(x => x.key === 'savings')!.benchmark).toBe('至少 20%，30% 以上為佳');
    expect(m.find(x => x.key === 'liquidity')).toMatchObject({ label: '緊急預備金', benchmark: '至少 3 個月支出，6 個月為佳' });
  });
});

describe('投資占比只看金融資產(不含自用房、車)', () => {
  const investScore = (input: HealthScoreInput) =>
    calculateHealthScore(input).metrics.find(m => m.key === 'investment')!;

  it('有自用住宅時不會被判投資太少:分母扣掉固定資產', () => {
    // 總資產 1,200 萬,其中房子 1,000 萬;投資 100 萬 = 金融資產 200 萬的 50%
    const input = { ...base, totalAssets: 12_000_000, fixedAssets: 10_000_000, investmentAssets: 1_000_000 };
    expect(investScore({ ...input, fixedAssets: undefined }).score).toBeLessThan(60);
    expect(investScore(input)).toMatchObject({ score: 100, rawValue: 0.5 });
  });

  it('固定資產超過總資產(資料異常)時不會除以負數', () => {
    const m = investScore({ ...base, totalAssets: 1_000_000, fixedAssets: 2_000_000, investmentAssets: 0 });
    expect(m.rawValue).toBe(0);
  });
});

describe('spansRuleChange', () => {
  it('紀錄橫跨評分規則調整日時為 true,全在同一側或不足兩筆時為 false', () => {
    expect(spansRuleChange(['2026-01-02', '2026-12-31'])).toBe(true);
    expect(spansRuleChange(['2026-01-02', '2026-12-10'])).toBe(false);
    expect(spansRuleChange(['2027-01-02', '2027-12-31'])).toBe(false);
    expect(spansRuleChange(['2026-12-12', '2026-12-20'])).toBe(true);
    expect(spansRuleChange([])).toBe(false);
  });
});
