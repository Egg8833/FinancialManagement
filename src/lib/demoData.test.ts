import { describe, it, expect } from 'vitest';
import {
  buildPreviewSnapshots, GOAL_TEMPLATES, ASSET_CATEGORY_TEMPLATES,
  DEMO_PERSONAS, buildDemoDataset, isDemoAssets, isDemoId, detectDemoPersona,
  annuityPayment, nextPaymentDateFrom, planLegacyDemoMigration, LEGACY_DEMO,
} from './demoData';

describe('buildPreviewSnapshots', () => {
  const today = new Date(2026, 11, 1);

  it('產生 months+1 筆，依日期遞增，最後一筆為今天且等於目前值', () => {
    const snaps = buildPreviewSnapshots({ totalAssets: 1_000_000, totalLiabilities: 200_000 }, today, 6);
    expect(snaps).toHaveLength(7);
    const dates = snaps.map(s => s.date);
    expect([...dates].sort()).toEqual(dates);
    const last = snaps[snaps.length - 1];
    expect(last.date).toBe('2026-12-01');
    expect(last.totalAssets).toBe(1_000_000);
    expect(last.totalLiabilities).toBe(200_000);
    expect(last.netWorth).toBe(800_000);
  });

  it('整體呈成長趨勢（第一筆淨值小於最後一筆）', () => {
    const snaps = buildPreviewSnapshots({ totalAssets: 5_000_000, totalLiabilities: 1_000_000 }, today);
    expect(snaps[0].netWorth).toBeLessThan(snaps[snaps.length - 1].netWorth);
  });

  it('netWorth = totalAssets - totalLiabilities', () => {
    for (const s of buildPreviewSnapshots({ totalAssets: 300_000, totalLiabilities: 50_000 }, today)) {
      expect(s.netWorth).toBe(s.totalAssets - s.totalLiabilities);
    }
  });
});

describe('templates', () => {
  it('緊急預備金依月支出 ×6 並取整到萬', () => {
    const t = GOAL_TEMPLATES.find(g => g.icon === 'emergency')!;
    expect(t.suggestTarget(35_000)).toBe(210_000);
    expect(t.suggestTarget(0)).toBe(300_000);
  });

  it('資產類別範本皆為空項目且 id 不重複', () => {
    const ids = ASSET_CATEGORY_TEMPLATES.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ASSET_CATEGORY_TEMPLATES.every(c => c.items.length === 0)).toBe(true);
  });
});

describe('demo personas', () => {
  const today = new Date(2026, 11, 1);

  it('每個人設都含 l1（首頁靠它辨識範例），且所有股票/貸款/收支/目標 id 皆可被辨識為範例', () => {
    for (const p of DEMO_PERSONAS) {
      const d = p.build(today);
      expect(isDemoAssets(d.assets)).toBe(true);
      const ids = [
        ...d.stocks, ...d.loans, ...d.staking, ...d.goals,
        ...d.cashflow.income, ...d.cashflow.expense,
      ].map(x => x.id);
      expect(ids.every(isDemoId)).toBe(true);
    }
  });

  it('貸款下次繳款日都在今天之後（不會一進站就跳逾期提醒）', () => {
    for (const p of DEMO_PERSONAS) {
      for (const loan of p.build(today).loans) {
        expect(loan.nextPaymentDate! > '2026-12-01').toBe(true);
      }
    }
  });

  it('股票 avgCost 為總成本（每股均價落在合理區間，避免誤填成每股價格）', () => {
    for (const p of DEMO_PERSONAS) {
      for (const st of p.build(today).stocks) {
        const perShare = st.avgCost / st.shares;
        expect(perShare).toBeGreaterThan(10);
        expect(perShare).toBeLessThan(3000);
      }
    }
  });

  it('質押借款的擔保品股數不超過持股', () => {
    const d = buildDemoDataset('investor', today);
    for (const s of d.stocks) expect(s.collateralShares ?? 0).toBeLessThanOrEqual(s.shares);
  });

  it('detectDemoPersona 可辨識未修改的人設、改過就回傳 null', () => {
    const d = buildDemoDataset('starter', today);
    expect(detectDemoPersona(d.assets)?.key).toBe('starter');
    const edited = d.assets.map(c => ({ ...c, items: c.items.map(i => ({ ...i, amount: i.amount + 1 })) }));
    expect(detectDemoPersona(edited)).toBeNull();
  });
});

describe('loan helpers', () => {
  it('annuityPayment 本息平均攤還', () => {
    expect(annuityPayment(1_200_000, 0, 120)).toBe(10_000);
    expect(annuityPayment(1_000_000, 2, 240)).toBe(5_059);
  });

  it('nextPaymentDateFrom 取今天之後最近的繳款日', () => {
    expect(nextPaymentDateFrom(new Date(2026, 11, 1), 10)).toBe('2026-12-10');
    expect(nextPaymentDateFrom(new Date(2026, 11, 15), 10)).toBe('2027-01-10');
    expect(nextPaymentDateFrom(new Date(2026, 11, 10), 10)).toBe('2027-01-10');
  });
});

describe('planLegacyDemoMigration', () => {
  const today = new Date(2026, 11, 1);
  const legacy = {
    assets: LEGACY_DEMO.assets, liabilities: LEGACY_DEMO.liabilities, stocks: LEGACY_DEMO.stocks,
    loans: LEGACY_DEMO.loans, staking: LEGACY_DEMO.staking, cashflow: LEGACY_DEMO.cashflow,
  };

  it('全部都是未修改的舊範例 → full', () => {
    expect(planLegacyDemoMigration(legacy, today)).toEqual({ kind: 'full' });
  });

  it('資產改過、貸款與質押沒改 → 只修正日期', () => {
    const assets = [{ ...legacy.assets[0], items: [{ id: 'x', name: '我的帳戶', amount: 1 }] }];
    const plan = planLegacyDemoMigration({ ...legacy, assets }, today);
    expect(plan.kind).toBe('partial');
    if (plan.kind !== 'partial') return;
    expect(plan.loans!.find(l => l.id === 'loan1')!.nextPaymentDate).toBe('2026-12-11');
    expect(plan.loans!.find(l => l.id === 'loan2')!.nextPaymentDate).toBeUndefined();
    expect(plan.staking!.find(s => s.id === 's1')!.repayDate! > '2027-01-01').toBe(true);
  });

  it('全部改過 → none', () => {
    const plan = planLegacyDemoMigration({
      ...legacy,
      assets: [], loans: [], staking: [],
    }, today);
    expect(plan).toEqual({ kind: 'none' });
  });
});
