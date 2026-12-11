/** 到價提醒 Email:找出觸發的持股、避免重複寄送 */

export type PriceAlertHit = {
  symbol: string;
  name?: string;
  hit: 'above' | 'below';
  target: number;
  price: number;
  currency: string;
};

type StockWithAlert = {
  symbol: string;
  shortName?: string;
  currentPrice: number;
  currency: string;
  priceAlert?: { hit: 'above' | 'below'; target: number };
};

export const priceAlertKey = (h: Pick<PriceAlertHit, 'symbol' | 'hit' | 'target'>) => `${h.symbol}:${h.hit}:${h.target}`;

/** 目前觸發中的到價提醒(同代號多個證券戶只列一次) */
export function priceAlertHits(stocks: StockWithAlert[]): PriceAlertHit[] {
  const seen = new Set<string>();
  const out: PriceAlertHit[] = [];
  for (const s of stocks) {
    if (!s.priceAlert || !(s.currentPrice > 0)) continue;
    const h: PriceAlertHit = {
      symbol: s.symbol, name: s.shortName, hit: s.priceAlert.hit, target: s.priceAlert.target,
      price: s.currentPrice, currency: s.currency,
    };
    const k = priceAlertKey(h);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(h);
  }
  return out;
}

/**
 * 這次該寄的提醒(尚未寄過的觸發),以及新的「已寄送」紀錄。
 * 紀錄只保留目前仍觸發中的:價格離開後再次觸發會重新通知;改了目標價也會重新通知。
 * unquoted 為這次查不到報價的代號:不知道是否還在觸發,保留原紀錄,避免報價恢復後重複寄。
 */
export function planPriceAlerts(
  hits: PriceAlertHit[], sent: string[], unquoted: ReadonlySet<string> = new Set(),
): { due: PriceAlertHit[]; nextSent: string[] } {
  const done = new Set(sent);
  return {
    due: hits.filter(h => !done.has(priceAlertKey(h))),
    nextSent: [...hits.map(priceAlertKey), ...sent.filter(k => unquoted.has(k.split(':')[0]))],
  };
}
