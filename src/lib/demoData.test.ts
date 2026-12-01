import { describe, it, expect } from 'vitest';
import { buildPreviewSnapshots, GOAL_TEMPLATES, ASSET_CATEGORY_TEMPLATES } from './demoData';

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
