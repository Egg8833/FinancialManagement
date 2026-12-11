import { describe, it, expect } from 'vitest';
import type { StockItem, StockQuote } from '../types';
import {
  isUSDPosition, positionTWD, estimateFee, estimateSellTax, estimateSell, splitForSell,
  realizedProfit, applyBuy, weightedHoldingDays, annualize, cashDividendsBySymbolTWD,
  sharesHeldOn, buildAutoDividendRecords, earliestBuyDate,
  allocateDividends, checkPriceAlert, formatQty, marketOpenStatus, toCSV, largestSingleStock,
} from './stockCalc';

const tw = (o: Partial<StockItem> = {}): StockItem => ({ id: 'a', symbol: '2330.TW', shares: 2040, avgCost: 1_820_020, ...o });
const q = (price: number, currency = 'TWD'): StockQuote => ({ price, changePercent: 0, currency });

describe('幣別 / 換匯', () => {
  it('有報價時以報價幣別為準', () => {
    expect(isUSDPosition('BTC-USD', q(1, 'USD'))).toBe(true);
    expect(isUSDPosition('0700.HK', q(1, 'HKD'))).toBe(false);
  });
  it('無報價時台股為 TWD、其餘為 USD', () => {
    expect(isUSDPosition('2330.TW')).toBe(false);
    expect(isUSDPosition('AAPL')).toBe(true);
  });
  it('美股無報價時成本仍換匯，市值以成本代替', () => {
    const p = positionTWD({ id: 'u', symbol: 'AAPL', shares: 10, avgCost: 1500 }, undefined, 32);
    expect(p.costTWD).toBe(48_000);
    expect(p.valueTWD).toBe(48_000);
    expect(p.hasQuote).toBe(false);
  });
  it('有報價時市值 = 現價 × 股數 × 匯率', () => {
    const p = positionTWD({ id: 'u', symbol: 'AAPL', shares: 10, avgCost: 1500 }, q(200, 'USD'), 32);
    expect(p.valueTWD).toBe(64_000);
  });
});

describe('稅費', () => {
  it('台股個股：手續費 0.1425%、證交稅 0.3%', () => {
    expect(estimateFee('2330.TW', 1000, 1000)).toBe(1425);
    expect(estimateSellTax('2330.TW', 1000, 1000)).toBe(3000);
  });
  it('ETF 證交稅 0.1%', () => {
    expect(estimateSellTax('0050.TW', 1000, 200)).toBe(200);
  });
  it('手續費下限：整股 20、零股 1', () => {
    expect(estimateFee('2330.TW', 1000, 1)).toBe(20);
    expect(estimateFee('2330.TW', 1, 10)).toBe(1);
  });
  it('美股不計稅費', () => {
    expect(estimateFee('AAPL', 10, 200)).toBe(0);
    expect(estimateSellTax('AAPL', 10, 200)).toBe(0);
  });
  it('全部賣出淨損益扣除稅費', () => {
    const e = estimateSell(tw({ shares: 1000, avgCost: 500_000 }), 1000);
    expect(e.net).toBe(1_000_000 - 1425 - 3000);
    expect(e.netProfit).toBe(e.net - 500_000);
  });
});

describe('部分賣出', () => {
  it('依股數比例分攤成本', () => {
    const { soldCost, remaining } = splitForSell(tw({ shares: 2000, avgCost: 1_000_000, collateralShares: 2000 }), 500);
    expect(soldCost).toBe(250_000);
    expect(remaining?.shares).toBe(1500);
    expect(remaining?.avgCost).toBe(750_000);
    // 台股只能整張質押：剩 1,500 股時擔保品捨去為 1 張
    expect(remaining?.collateralShares).toBe(1000);
  });
  it('全部賣出時 remaining 為 null', () => {
    const { soldCost, remaining } = splitForSell(tw({ shares: 1000, avgCost: 600_000 }), 1000);
    expect(soldCost).toBe(600_000);
    expect(remaining).toBeNull();
  });
  it('已實現損益 = 賣出金額 − 稅費 − 分攤成本', () => {
    expect(realizedProfit(250_000, { shares: 500, price: 1000, fee: 712, tax: 1500 })).toBe(500_000 - 712 - 1500 - 250_000);
  });
});

describe('加碼', () => {
  it('首次加碼會補上原持倉紀錄，成本含手續費', () => {
    let n = 0;
    const next = applyBuy(tw({ shares: 1000, avgCost: 500_000, purchaseDate: '2024-01-01' }),
      { shares: 1000, price: 800, fee: 1140, date: '2025-01-01' }, () => `t${n++}`);
    expect(next.shares).toBe(2000);
    expect(next.avgCost).toBe(500_000 + 800_000 + 1140);
    expect(next.trades).toHaveLength(2);
    expect(next.trades![0]).toMatchObject({ date: '2024-01-01', shares: 1000, price: 500 });
    expect(next.purchaseDate).toBe('2024-01-01');
  });
});

describe('持有期間 / 年化', () => {
  const now = new Date('2026-01-01').getTime();
  it('依成本加權平均持有天數', () => {
    const item = tw({
      trades: [
        { id: '1', date: '2025-01-01', shares: 1, price: 100, fee: 0 },
        { id: '2', date: '2026-01-01', shares: 1, price: 100, fee: 0 },
      ],
    });
    expect(weightedHoldingDays(item, now)).toBeCloseTo(365 / 2);
  });
  it('無買入紀錄時用購買日', () => {
    expect(weightedHoldingDays(tw({ purchaseDate: '2025-01-01' }), now)).toBe(365);
    expect(weightedHoldingDays(tw(), now)).toBeNull();
  });
  it('年化：持有一年報酬即年化報酬；未滿 7 天不算', () => {
    expect(annualize(0.1, 365)).toBeCloseTo(0.1);
    expect(annualize(0.1, 3)).toBeNull();
  });
});

describe('股利', () => {
  it('只計現金股利並換匯，依股數分攤到各證券戶', () => {
    const by = cashDividendsBySymbolTWD([
      { id: '1', symbol: '2330.TW', date: '2025-01-01', dividendPerShare: 4, shares: 3000, currency: 'TWD', source: 'manual' },
      { id: '2', symbol: '2330.TW', date: '2025-02-01', dividendPerShare: 0.1, shares: 3000, currency: 'TWD', source: 'manual', type: 'stock' },
      { id: '3', symbol: 'AAPL', date: '2025-01-01', dividendPerShare: 1, shares: 10, currency: 'USD', source: 'auto' },
    ], 32);
    expect(by.get('2330.TW')).toBe(12_000);
    expect(by.get('AAPL')).toBe(320);
    const alloc = allocateDividends([tw({ id: 'x', shares: 2000 }), tw({ id: 'y', shares: 1000 })], by);
    expect(alloc.get('x')).toBe(8000);
    expect(alloc.get('y')).toBe(4000);
  });
});

describe('到價提醒', () => {
  it('觸及目標價或停損價', () => {
    expect(checkPriceAlert(tw({ alertAbove: 2000 }), q(2280))).toBe('above');
    expect(checkPriceAlert(tw({ alertBelow: 2300 }), q(2280))).toBe('below');
    expect(checkPriceAlert(tw({ alertAbove: 3000, alertBelow: 1000 }), q(2280))).toBeNull();
    expect(checkPriceAlert(tw({ alertAbove: 1 }))).toBeNull();
  });
});

describe('顯示 / 時間 / CSV', () => {
  it('台股張數格式', () => {
    expect(formatQty(2040, '台股')).toBe('2 張 40 股');
    expect(formatQty(3000, '台股')).toBe('3 張');
    expect(formatQty(40, '台股')).toBe('40 股');
    expect(formatQty(10, '美股')).toBe('10 股');
  });
  it('開盤判斷', () => {
    // 2026-12-01 (二) 10:00 台北 = 02:00 UTC
    expect(marketOpenStatus(new Date('2026-12-01T02:00:00Z'))).toEqual({ tw: true, us: false });
    // 2026-12-01 (二) 10:00 紐約 (EST) = 15:00 UTC
    expect(marketOpenStatus(new Date('2026-12-01T15:00:00Z'))).toEqual({ tw: false, us: true });
    // 週六
    expect(marketOpenStatus(new Date('2026-12-05T02:00:00Z'))).toEqual({ tw: false, us: false });
  });
  it('CSV 跳脫逗號與引號', () => {
    expect(toCSV([['a,b', 'c"d', 1]])).toBe('"a,b","c""d",1');
    // 公式注入:文字以 = + - @ 開頭加 ' ;數字(含負數)不受影響
    expect(toCSV([['=HYPERLINK("x")', '+1', '@SUM', '一般', -5]])).toBe(`"'=HYPERLINK(""x"")",'+1,'@SUM,一般,-5`);
  });
});

describe('股利:除息日持股換算', () => {
  const t = (date: string, shares: number) => ({ id: date, date, shares, price: 1, fee: 0 });

  it('除息日前買進才有權領息(當天買不算)', () => {
    const p = { symbol: '0056.TW', shares: 1000, purchaseDate: '2024-03-01' };
    expect(sharesHeldOn(p, '2024-03-02')).toBe(1000);
    expect(sharesHeldOn(p, '2024-03-01')).toBe(0);
  });

  it('依買入紀錄累計除息日當時的股數', () => {
    const p = { symbol: '0056.TW', shares: 3000, purchaseDate: '2024-01-01', trades: [t('2024-01-01', 1000), t('2024-06-01', 2000)] };
    expect(sharesHeldOn(p, '2024-04-18')).toBe(1000);
    expect(sharesHeldOn(p, '2024-07-16')).toBe(3000);
  });

  it('已賣出部位:除息日當天或之後賣出仍領息', () => {
    const p = { symbol: '0056.TW', shares: 1000, purchaseDate: '2024-01-01', removedDate: '2024-07-16T04:00:00.000Z' };
    expect(sharesHeldOn(p, '2024-07-16')).toBe(1000);
    expect(sharesHeldOn(p, '2024-10-16')).toBe(0);
  });

  it('無日期資訊時不計', () => {
    expect(sharesHeldOn({ symbol: 'X', shares: 100 }, '2024-01-01')).toBe(0);
  });

  it('部分賣出後依比例分攤,合計等於實際持股', () => {
    const trades = [t('2024-01-01', 1000), t('2024-06-01', 1000)];
    const remain = { symbol: 'A', shares: 1000, trades };
    const sold = { symbol: 'A', shares: 1000, trades, removedDate: '2024-12-01T04:00:00.000Z' };
    const held = (d: string) => sharesHeldOn(remain, d) + sharesHeldOn(sold, d);
    expect(held('2024-03-01')).toBe(1000);
    expect(held('2024-07-01')).toBe(2000);
    expect(held('2025-01-10')).toBe(1000);
  });

  it('同代號多個證券戶合併成一筆,不重複也不漏算', () => {
    const recs = buildAutoDividendRecords('0056.TW', [
      { date: '2024-01-17', dividendPerShare: 0.7 },
      { date: '2024-04-18', dividendPerShare: 0.79 },
    ], [
      { symbol: '0056.TW', shares: 1000, purchaseDate: '2023-12-01' },
      { symbol: '0056.TW', shares: 500, purchaseDate: '2024-02-01' },
      { symbol: '2330.TW', shares: 9999, purchaseDate: '2020-01-01' },
    ], 'TWD');
    expect(recs.map(r => [r.date, r.shares])).toEqual([['2024-01-17', 1000], ['2024-04-18', 1500]]);
    expect(recs[0]).toMatchObject({ id: 'auto-0056.TW-2024-01-17', source: 'auto', type: 'cash', currency: 'TWD' });
  });

  it('最早買入日取 purchaseDate 與紀錄中最早者', () => {
    expect(earliestBuyDate({ symbol: 'A', shares: 1, purchaseDate: '2024-05-01', trades: [t('2024-02-01', 1)] })).toBe('2024-02-01');
    expect(earliestBuyDate({ symbol: 'A', shares: 1 })).toBeNull();
  });
});

describe('largestSingleStock', () => {
  const hold = (symbol: string, shares: number, avgCost = 0, platform = 'A'): StockItem => ({ id: `${symbol}-${platform}`, symbol, shares, avgCost, platform });
  const q = (price: number, currency: string, shortName: string, isFund?: boolean): StockQuote => ({ price, changePercent: 0, currency, shortName, ...(isFund === undefined ? {} : { isFund }) });

  it('跨證券戶合併同一檔,換算台幣後取最大的個股', () => {
    const items = [hold('2330.TW', 100, 0, 'A'), hold('2330.TW', 100, 0, 'B'), hold('NVDA', 10)];
    const quotes = { '2330.TW': q(1000, 'TWD', '台積電'), NVDA: q(500, 'USD', 'NVIDIA', false) };
    expect(largestSingleStock(items, quotes, 32)).toEqual({ name: '台積電', valueTWD: 200_000 });
  });

  it('ETF 與基金不算單一個股', () => {
    const items = [hold('0050.TW', 1000), hold('VOO', 100), hold('2317.TW', 10)];
    const quotes = { '0050.TW': q(200, 'TWD', '元大台灣50'), VOO: q(600, 'USD', 'VOO', true), '2317.TW': q(200, 'TWD', '鴻海') };
    expect(largestSingleStock(items, quotes, 32)).toEqual({ name: '鴻海', valueTWD: 2_000 });
  });

  it('海外標的還不知道是不是 ETF 時先不判定,避免誤扣', () => {
    expect(largestSingleStock([hold('VOO', 100, 50_000)], {}, 32)).toBeNull();
    expect(largestSingleStock([hold('VOO', 100)], { VOO: q(600, 'USD', 'VOO') }, 32)).toBeNull();
  });

  it('台股個股沒有報價時以成本計,名稱用代號', () => {
    expect(largestSingleStock([hold('2330.TW', 100, 60_000)], {}, 32)).toEqual({ name: '2330', valueTWD: 60_000 });
    expect(largestSingleStock([], {}, 32)).toBeNull();
  });
});
