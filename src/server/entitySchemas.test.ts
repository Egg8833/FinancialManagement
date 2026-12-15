import { describe, it, expect } from 'vitest';
import { assetCategorySchema, liabilityItemSchema, assetSnapshotSchema, appStateEntrySchema } from './entitySchemas';

describe('entitySchemas', () => {
  it('接受合法 AssetCategory', () => {
    const ok = assetCategorySchema.safeParse({
      id: 'liquid', title: '流動資金', description: '現金', colorClass: 'bg-emerald-400',
      bgClass: 'bg-emerald-50', updatedAt: '剛剛',
      items: [{ id: 'l1', name: '活存', amount: 1000 }],
    });
    expect(ok.success).toBe(true);
  });

  it('保留資產項目的 updatedAt(逐項過期提醒用),不會在驗證時被去除', () => {
    const parsed = assetCategorySchema.parse({
      id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt: '',
      items: [{ id: 'l1', name: '活存', amount: 1000, updatedAt: '2026-12-10T00:00:00.000Z' }],
    });
    expect(parsed.items[0].updatedAt).toBe('2026-12-10T00:00:00.000Z');
  });

  it('拒絕 items 缺 amount 的 AssetCategory', () => {
    const bad = assetCategorySchema.safeParse({
      id: 'x', title: 't', description: '', colorClass: '', bgClass: '', updatedAt: '',
      items: [{ id: 'l1', name: '活存' }],
    });
    expect(bad.success).toBe(false);
  });

  it('接受合法 LiabilityItem 並拒絕非法 icon', () => {
    expect(liabilityItemSchema.safeParse({
      id: 'li1', name: '房貸', description: '', amount: 100, updatedAt: '', icon: 'building',
    }).success).toBe(true);
    expect(liabilityItemSchema.safeParse({
      id: 'li1', name: '房貸', description: '', amount: 100, updatedAt: '', icon: 'car',
    }).success).toBe(false);
  });

  it('接受含選填欄位的 AssetSnapshot', () => {
    expect(assetSnapshotSchema.safeParse({
      id: 's1', date: '2026-07-18', totalAssets: 1, totalLiabilities: 0, netWorth: 1,
      healthScore: 80, liquid: 1,
    }).success).toBe(true);
  });

  it('拒絕過長字串與過大的 appState value', () => {
    expect(liabilityItemSchema.safeParse({
      id: 'l1', name: 'x'.repeat(201), description: '', amount: 1, updatedAt: '', icon: 'building',
    }).success).toBe(false);
    expect(appStateEntrySchema.safeParse({ id: 'goals', value: 'x'.repeat(1024 * 1024 + 1) }).success).toBe(false);
    expect(appStateEntrySchema.safeParse({ id: 'goals', value: { a: [1, 2, 3] } }).success).toBe(true);
  });

  it('appState 只接受白名單鍵名與合理年份的每月收支鍵', () => {
    const ok = (id: string) => appStateEntrySchema.safeParse({ id, value: 1 }).success;
    expect(ok('stockItems')).toBe(true);
    expect(ok('monthlyRecords:2026')).toBe(true);
    expect(ok('priceAlertSent')).toBe(true);
    expect(ok('junk1')).toBe(false);
    expect(ok('monthlyRecords')).toBe(false); // 舊版整包鍵已停用
    expect(ok('monthlyRecords:9999')).toBe(false);
    expect(ok('monthlyRecords:2026x')).toBe(false);
  });
});
