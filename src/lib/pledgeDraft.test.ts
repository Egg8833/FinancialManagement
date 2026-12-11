import { describe, it, expect } from 'vitest';
import { draftPledgeItem, mergeDraftHoldings, parsePledgeDraft, type PledgeDraft } from './pledgeDraft';
import type { StockItem } from '../types';

const draft: PledgeDraft = {
  borrow: 500_000, ratePct: 2.4, holdings: [{ symbol: '0050.TW', lots: 10, price: 100 }],
};
const seqId = () => { let n = 0; return () => `new-${++n}`; };

describe('draftPledgeItem', () => {
  it('產生一筆質押借款', () => {
    expect(draftPledgeItem(draft, '元大', 'p1')).toEqual(
      { id: 'p1', name: '股票質押借款', protocol: '元大', amount: 500_000, value: 500_000, apy: 2.4 });
  });
});

describe('mergeDraftHoldings', () => {
  it('沒有持股時新增,成本以目前股價暫代', () => {
    expect(mergeDraftHoldings([], draft, '元大', seqId())).toEqual([
      { id: 'new-1', symbol: '0050.TW', platform: '元大', shares: 10_000, avgCost: 1_000_000, collateralShares: 10_000 },
    ]);
  });

  it('沒填券商時,借款與持股都歸在「未分類」才對得起來', () => {
    expect(draftPledgeItem(draft, ' ', 'p1').protocol).toBe('未分類');
    expect(mergeDraftHoldings([], draft, ' ', seqId())[0].platform).toBe('未分類');
  });

  it('同券商已有足夠持股時只增加擔保股數,不動股數與成本', () => {
    const s: StockItem = { id: 'a', symbol: '0050.TW', platform: '元大', shares: 30_000, avgCost: 900_000, collateralShares: 5000 };
    expect(mergeDraftHoldings([s], draft, '元大', seqId())).toEqual([{ ...s, collateralShares: 15_000 }]);
  });

  it('同券商持股不足時補足股數,只有補上的部分以目前股價計成本', () => {
    const s: StockItem = { id: 'a', symbol: '0050.TW', platform: '元大', shares: 4000, avgCost: 200_000 };
    expect(mergeDraftHoldings([s], draft, '元大', seqId()))
      .toEqual([{ ...s, shares: 10_000, avgCost: 800_000, collateralShares: 10_000 }]);
  });

  it('其他券商的同一檔股票不受影響', () => {
    const s: StockItem = { id: 'a', symbol: '0050.TW', platform: '國泰', shares: 30_000, avgCost: 1 };
    const next = mergeDraftHoldings([s], draft, '元大', seqId());
    expect(next).toHaveLength(2);
    expect(next[0]).toBe(s);
  });

  it('試算時同一檔分兩列輸入,合併成一筆持股', () => {
    const twice = { ...draft, holdings: [...draft.holdings, { symbol: '0050.TW', lots: 2, price: 100 }] };
    const next = mergeDraftHoldings([], twice, '元大', seqId());
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ shares: 12_000, collateralShares: 12_000, avgCost: 1_200_000 });
  });
});

describe('parsePledgeDraft', () => {
  it('可還原存下的內容', () => {
    expect(parsePledgeDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it('沒有內容、格式錯誤或數字不合理時回傳 null', () => {
    expect(parsePledgeDraft(null)).toBeNull();
    expect(parsePledgeDraft('{壞掉')).toBeNull();
    expect(parsePledgeDraft(JSON.stringify({ ...draft, borrow: -1 }))).toBeNull();
    expect(parsePledgeDraft(JSON.stringify({ ...draft, holdings: [] }))).toBeNull();
    expect(parsePledgeDraft(JSON.stringify({ ...draft, holdings: [{ symbol: '<b>', lots: 1, price: 1 }] }))).toBeNull();
  });
});
