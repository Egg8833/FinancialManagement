import { describe, expect, it } from 'vitest';
import { buildDemoDataset, ASSET_CATEGORY_TEMPLATES, type DemoDataset } from './demoData';
import { isDemoItemId, countDemoAndOwn, stripDemoItems, hasOwnAssetData, stripDemoMonthlyRecords } from './demoCleanup';

const today = new Date(2026, 11, 13);
const empty = (): DemoDataset => ({
  assets: [], liabilities: [], stocks: [], loans: [], pledges: [],
  cashflow: { income: [], expense: [] }, goals: [], policies: [], creditCards: [],
});

/** 從範例開始,把自己的一筆資產加進「流動資金」 */
function mixed(): DemoDataset {
  const d = buildDemoDataset('family', today);
  return {
    ...d,
    assets: d.assets.map(c => (c.id === 'liquid'
      ? { ...c, items: [...c.items, { id: '1765600000000', name: '我的活存', amount: 123 }] }
      : c)),
    stocks: [...d.stocks, { ...d.stocks[0], id: '1765600000001', symbol: '2884.TW' }],
  };
}

describe('isDemoItemId 範例項目的 id', () => {
  it('資產、負債的範例 id(l1、li2…)與其他資料的 demo- 前綴都算範例', () => {
    for (const id of ['l1', 'i3', 'f2', 'r1', 'li2', 'demo-st-0050', 'demo-goal-fire']) expect(isDemoItemId(id)).toBe(true);
  });
  it('使用者新增的(時間戳記)、股票自動項目不算', () => {
    for (const id of ['1765600000000', 'auto-stocks', 'liquid']) expect(isDemoItemId(id)).toBe(false);
  });
});

describe('countDemoAndOwn 範例與自己的資料各有幾筆', () => {
  it('剛載入的範例:全部是範例', () => {
    const c = countDemoAndOwn(buildDemoDataset('investor', today));
    expect(c.own).toBe(0);
    expect(c.demo).toBeGreaterThan(0);
  });
  it('範例裡加了自己的資產與股票:兩邊都有', () => {
    expect(countDemoAndOwn(mixed())).toMatchObject({ own: 2 });
  });
  it('沒有任何資料', () => {
    expect(countDemoAndOwn(empty())).toEqual({ demo: 0, own: 0 });
  });
});

describe('stripDemoItems 只移除範例項目', () => {
  it('自己新增的資產、股票留著;範例項目全部移除', () => {
    const out = stripDemoItems(mixed(), { keepCategories: true });
    expect(countDemoAndOwn(out)).toEqual({ demo: 0, own: 2 });
    expect(out.assets.find(c => c.id === 'liquid')?.items.map(i => i.name)).toEqual(['我的活存']);
    expect(out.stocks.map(s => s.symbol)).toEqual(['2884.TW']);
  });

  it('保留常用類別:四個常用類別都在(空的也留);全部清空:只留還有項目的類別', () => {
    const keep = stripDemoItems(buildDemoDataset('starter', today), { keepCategories: true });
    expect(keep.assets.map(c => c.id).sort()).toEqual(ASSET_CATEGORY_TEMPLATES.map(t => t.id).sort());
    expect(keep.assets.every(c => c.items.length === 0)).toBe(true);
    expect(stripDemoItems(buildDemoDataset('starter', today), { keepCategories: false }).assets).toEqual([]);
    expect(stripDemoItems(mixed(), { keepCategories: false }).assets.map(c => c.id)).toEqual(['liquid']);
  });

  it('使用者自建的類別即使是空的也保留', () => {
    const d = { ...empty(), assets: [{ id: '1765600000009', title: '收藏品', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [] }] };
    expect(stripDemoItems(d, { keepCategories: false }).assets).toHaveLength(1);
  });
});

describe('hasOwnAssetData 有沒有自己的資產或負債(備份提醒用)', () => {
  it('只有範例:沒有;混入一筆自己的:有', () => {
    const d = buildDemoDataset('family', today);
    expect(hasOwnAssetData(d.assets, d.liabilities)).toBe(false);
    expect(hasOwnAssetData(mixed().assets, d.liabilities)).toBe(true);
    expect(hasOwnAssetData([], [{ id: '1765600000002', name: '信用卡', description: '', amount: 1, updatedAt: '', icon: 'creditCard' }])).toBe(true);
  });
});

describe('stripDemoMonthlyRecords 每月收支紀錄', () => {
  const item = (id: string) => ({ id, name: id, amount: 100, category: '其他', isRecurring: true });
  it('移除範例收支項目;月份只剩範例的整個拿掉(才會改用自己的固定收支)', () => {
    const out = stripDemoMonthlyRecords({
      '2026-11': { income: [item('demo-in-salary'), item('1765600000003')], expense: [item('demo-ex-food')] },
      '2026-10': { income: [item('demo-in-salary')], expense: [] },
    });
    expect(Object.keys(out)).toEqual(['2026-11']);
    expect(out['2026-11'].income.map(i => i.id)).toEqual(['1765600000003']);
    expect(out['2026-11'].expense).toEqual([]);
  });
});
