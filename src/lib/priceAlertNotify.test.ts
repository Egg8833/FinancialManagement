import { describe, it, expect } from 'vitest';
import { planPriceAlerts, priceAlertHits, priceAlertKey } from './priceAlertNotify';

const stock = (symbol: string, price: number, alert?: { hit: 'above' | 'below'; target: number }) =>
  ({ symbol, shortName: symbol, currentPrice: price, currency: 'TWD', priceAlert: alert });

describe('priceAlertHits', () => {
  it('只列觸發中的,同代號多個證券戶只列一次,無報價略過', () => {
    const hits = priceAlertHits([
      stock('2330.TW', 1200, { hit: 'above', target: 1100 }),
      stock('2330.TW', 1200, { hit: 'above', target: 1100 }),
      stock('0050.TW', 180),
      stock('AAPL', 0, { hit: 'below', target: 100 }),
    ]);
    expect(hits.map(priceAlertKey)).toEqual(['2330.TW:above:1100']);
  });
});

describe('planPriceAlerts', () => {
  const h = priceAlertHits([stock('2330.TW', 1200, { hit: 'above', target: 1100 })]);

  it('第一次觸發寄出,之後持續觸發不重複寄', () => {
    const first = planPriceAlerts(h, []);
    expect(first.due).toHaveLength(1);
    const second = planPriceAlerts(h, first.nextSent);
    expect(second.due).toHaveLength(0);
  });

  it('價格離開後紀錄清空,再次觸發會重新通知', () => {
    const left = planPriceAlerts([], ['2330.TW:above:1100']);
    expect(left.nextSent).toEqual([]);
    expect(planPriceAlerts(h, left.nextSent).due).toHaveLength(1);
  });

  it('改了目標價視為新的提醒', () => {
    const changed = priceAlertHits([stock('2330.TW', 1200, { hit: 'above', target: 1150 })]);
    expect(planPriceAlerts(changed, ['2330.TW:above:1100']).due).toHaveLength(1);
  });
});

describe('持股暫時沒有報價', () => {
  it('保留已寄紀錄,報價恢復後不重複寄', () => {
    const sent = ['2330.TW:above:1100', '0050.TW:below:150'];
    // 2330 沒報價、0050 有報價且已離開區間
    const r = planPriceAlerts([], sent, new Set(['2330.TW']));
    expect(r.nextSent).toEqual(['2330.TW:above:1100']);
  });
});
