import type { StockItem } from '../types';
import { isUSDPosition } from './stockCalc';

export type DailyBar = { date: string; close: number };
export type PortfolioPoint = { date: string; value: number };

/**
 * 由各代號的每日收盤價組出持股市值走勢(台幣)。
 * - 某天沒有收盤價(休市、跨市場日期不一致)時沿用之前最近一天的價格
 * - respectPurchaseDate:true 時購買日之前不計入(「我的資產實際走勢」);
 *   false 時把目前持股套用到整段期間(「目前組合」的價格報酬,用於和大盤比較,不受中途加碼影響)
 */
export function buildPortfolioSeries(
  items: StockItem[],
  barsBySymbol: Map<string, DailyBar[]>,
  usdToTwd: number,
  opts: { respectPurchaseDate: boolean } = { respectPurchaseDate: true },
): PortfolioPoint[] {
  const allDates = new Set<string>();
  for (const item of items) for (const b of barsBySymbol.get(item.symbol) ?? []) allDates.add(b.date);
  const sortedDates = Array.from(allDates).sort();

  const series = items.map(item => {
    const bars = barsBySymbol.get(item.symbol) ?? [];
    return { item, bars, map: new Map(bars.map(b => [b.date, b.close])) };
  });

  return sortedDates.map(date => {
    let total = 0;
    for (const { item, bars, map } of series) {
      if (opts.respectPurchaseDate && item.purchaseDate && date < item.purchaseDate) continue;
      let price = map.get(date);
      if (price === undefined) {
        for (let j = bars.length - 1; j >= 0; j--) {
          if (bars[j].date <= date) { price = bars[j].close; break; }
        }
      }
      if (price === undefined) continue;
      total += price * item.shares * (isUSDPosition(item.symbol) ? usdToTwd : 1);
    }
    return { date, value: Math.round(total) };
  });
}
