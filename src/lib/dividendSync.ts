/** 股利同步的純邏輯(useDividendSync 使用):決定要查哪些代號、怎麼合併查詢結果 */
import type { DividendRecord } from '../types';
import { earliestBuyDate, type DividendPosition } from './stockCalc';

/** 每個代號從哪天開始查除息:同代號跨證券戶、已賣出部位取最早的買進日;沒有日期的部位不查 */
export function dividendFetchPlan(positions: DividendPosition[]): Map<string, string> {
  const fromBySymbol = new Map<string, string>();
  for (const p of positions) {
    const d = earliestBuyDate(p);
    if (!d) continue;
    const cur = fromBySymbol.get(p.symbol);
    if (!cur || d < cur) fromBySymbol.set(p.symbol, d);
  }
  return fromBySymbol;
}

/**
 * 合併同步結果:查到的代號,自動紀錄整批換成新算的(股數變動、加碼、賣出都會反映);
 * 查詢失敗(不在 synced 裡)的代號保留舊紀錄;手動紀錄一律不動。
 */
export function mergeSyncedDividends(
  prev: DividendRecord[],
  synced: { symbol: string; records: DividendRecord[] }[],
): DividendRecord[] {
  const symbols = new Set(synced.map(r => r.symbol));
  return [
    ...prev.filter(r => !(r.source === 'auto' && symbols.has(r.symbol))),
    ...synced.flatMap(r => r.records),
  ];
}
