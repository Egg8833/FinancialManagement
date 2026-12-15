import type { DividendRecord, StockItem, StockQuote, StockTrade } from '../types';
import { getMarket, LOT_SIZE, normalizeCollateralShares, type Market } from './stockUtils';

// ─── 幣別 / 換匯 ─────────────────────────────────────────────────────────────

/**
 * 該標的原幣別是否為美元。有報價以報價幣別為準；無報價時台股視為 TWD，其餘視為 USD。
 * 全站統一用這個判斷，避免各頁面算出來的成本不一致。
 */
export function isUSDPosition(symbol: string, quote?: StockQuote): boolean {
  if (quote?.currency) return quote.currency === 'USD';
  return getMarket(symbol) !== '台股';
}

export function toTWDRate(symbol: string, quote: StockQuote | undefined, usdToTwd: number): number {
  return isUSDPosition(symbol, quote) ? usdToTwd : 1;
}

export type PositionTWD = {
  costTWD: number;
  /** 無報價時以成本代替市值 */
  valueTWD: number;
  hasQuote: boolean;
  rate: number;
};

export function positionTWD(item: StockItem, quote: StockQuote | undefined, usdToTwd: number): PositionTWD {
  const rate = toTWDRate(item.symbol, quote, usdToTwd);
  const costTWD = item.avgCost * rate;
  const valueTWD = quote ? quote.price * item.shares * rate : costTWD;
  return { costTWD, valueTWD, hasQuote: !!quote, rate };
}

/**
 * 持股總市值（TWD）。首頁淨資產、每日報表、股票頁共用：
 * 查不到報價的部位以成本計（避免報價暫時失敗時淨資產驟降）。
 */
export function totalStockValueTWD(
  items: StockItem[], quotes: Record<string, StockQuote | undefined>, usdToTwd: number,
): number {
  return items.reduce((sum, item) => sum + positionTWD(item, quotes[item.symbol], usdToTwd).valueTWD, 0);
}

// ─── 賣出稅費（台股） ────────────────────────────────────────────────────────

export const TW_FEE_RATE = 0.001425;   // 手續費 0.1425%（未折扣）
export const TW_TAX_STOCK = 0.003;     // 個股證交稅 0.3%
export const TW_TAX_ETF = 0.001;       // ETF 證交稅 0.1%

export function isTWEtf(symbol: string): boolean {
  return getMarket(symbol) === '台股' && /^00/.test(symbol);
}

/**
 * 是不是單一個股(集中度警示與健康評分共用)。ETF 與基金本身已分散,不算;
 * 海外標的還沒拿到類型(無報價或舊快取)時先當作不是,避免把 ETF 誤判成個股。
 */
export function isSingleStock(symbol: string, quote: StockQuote | undefined): boolean {
  return getMarket(symbol) === '台股' ? !isTWEtf(symbol) : quote?.isFund === false;
}

export type TopStock = { name: string; valueTWD: number };

/**
 * 市值最大的單一個股(跨證券戶合併同代號),健康分數判斷集中度用。
 */
export function largestSingleStock(
  items: StockItem[], quotes: Record<string, StockQuote | undefined>, usdToTwd: number,
): TopStock | null {
  const values = new Map<string, number>();
  for (const item of items) {
    const quote = quotes[item.symbol];
    if (!isSingleStock(item.symbol, quote)) continue;
    values.set(item.symbol, (values.get(item.symbol) ?? 0) + positionTWD(item, quote, usdToTwd).valueTWD);
  }
  let top: TopStock | null = null;
  for (const [symbol, valueTWD] of values) {
    if (valueTWD > (top?.valueTWD ?? 0)) top = { name: quotes[symbol]?.shortName || symbol.replace(/\.TWO?$/, ''), valueTWD };
  }
  return top;
}

/** 台股手續費：整股最低 20 元，零股最低 1 元；美股以 0 計（多數券商免手續費） */
export function estimateFee(symbol: string, shares: number, price: number): number {
  if (getMarket(symbol) !== '台股') return 0;
  const gross = shares * price;
  if (gross <= 0) return 0;
  const min = shares >= LOT_SIZE ? 20 : 1;
  return Math.max(min, Math.floor(gross * TW_FEE_RATE));
}

export function estimateSellTax(symbol: string, shares: number, price: number): number {
  if (getMarket(symbol) !== '台股') return 0;
  const rate = isTWEtf(symbol) ? TW_TAX_ETF : TW_TAX_STOCK;
  return Math.floor(shares * price * rate);
}

export type SellEstimate = { gross: number; fee: number; tax: number; net: number; netProfit: number };

/** 以現價全部賣出的預估（原幣別） */
export function estimateSell(item: StockItem, price: number): SellEstimate {
  const gross = item.shares * price;
  const fee = estimateFee(item.symbol, item.shares, price);
  const tax = estimateSellTax(item.symbol, item.shares, price);
  const net = gross - fee - tax;
  return { gross, fee, tax, net, netProfit: net - item.avgCost };
}

// ─── 部分賣出 / 加碼 ─────────────────────────────────────────────────────────

export type SellInput = { shares: number; price: number; fee: number; tax: number; date: string };

/** 依股數比例分攤成本。回傳賣出部分的成本與剩餘持倉（剩 0 股時 remaining 為 null） */
export function splitForSell(item: StockItem, sellShares: number): { soldCost: number; remaining: StockItem | null } {
  const shares = Math.min(Math.max(0, sellShares), item.shares);
  if (item.shares <= 0 || shares >= item.shares) return { soldCost: item.avgCost, remaining: null };
  const ratio = shares / item.shares;
  const soldCost = item.avgCost * ratio;
  const remainingShares = item.shares - shares;
  return {
    soldCost,
    remaining: {
      ...item,
      shares: remainingShares,
      avgCost: item.avgCost - soldCost,
      collateralShares: item.collateralShares
        ? normalizeCollateralShares(item.collateralShares, remainingShares, getMarket(item.symbol))
        : item.collateralShares,
    },
  };
}

export function realizedProfit(soldCost: number, sell: Pick<SellInput, 'shares' | 'price' | 'fee' | 'tax'>): number {
  return sell.shares * sell.price - sell.fee - sell.tax - soldCost;
}

export type BuyInput = { shares: number; price: number; fee: number; date: string };

/** 加碼：股數與總成本累加（含手續費），寫入買入紀錄；首次加碼會把原持倉補成第一筆紀錄 */
export function applyBuy(item: StockItem, buy: BuyInput, newId: () => string): StockItem {
  const trades: StockTrade[] = item.trades?.length
    ? [...item.trades]
    : item.shares > 0
      ? [{
          id: newId(),
          date: item.purchaseDate || buy.date,
          shares: item.shares,
          price: item.avgCost / item.shares,
          fee: 0,
        }]
      : [];
  trades.push({ id: newId(), date: buy.date, shares: buy.shares, price: buy.price, fee: buy.fee });
  const purchaseDate = item.purchaseDate && item.purchaseDate < buy.date ? item.purchaseDate : buy.date;
  return {
    ...item,
    shares: item.shares + buy.shares,
    avgCost: item.avgCost + buy.shares * buy.price + buy.fee,
    purchaseDate,
    trades,
  };
}

// ─── 持有期間 / 年化 ─────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

/** 成本加權平均持有天數；有買入紀錄時依各筆成本加權，否則用購買日 */
export function weightedHoldingDays(item: StockItem, now: number = Date.now()): number | null {
  if (item.trades?.length) {
    let w = 0, sum = 0;
    for (const t of item.trades) {
      const ts = new Date(t.date).getTime();
      if (Number.isNaN(ts)) continue;
      const cost = t.shares * t.price + t.fee;
      w += cost;
      sum += cost * Math.max(0, (now - ts) / DAY_MS);
    }
    if (w > 0) return sum / w;
  }
  if (!item.purchaseDate) return null;
  const ts = new Date(item.purchaseDate).getTime();
  if (Number.isNaN(ts)) return null;
  return Math.max(0, (now - ts) / DAY_MS);
}

/** 持有未滿 7 天不年化（數字會失真） */
export function annualize(totalReturnRatio: number, holdingDays: number | null): number | null {
  if (holdingDays == null || holdingDays < 7 || totalReturnRatio <= -1) return null;
  return Math.pow(1 + totalReturnRatio, 365 / holdingDays) - 1;
}

// ─── 股利 ────────────────────────────────────────────────────────────────────

/** 各代號已收現金股利（TWD）。股票股利為配股，不計金額 */
export function cashDividendsBySymbolTWD(records: DividendRecord[], usdToTwd: number): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of records) {
    if (r.type === 'stock') continue;
    const amt = r.dividendPerShare * r.shares * (r.currency === 'USD' ? usdToTwd : 1);
    map.set(r.symbol, (map.get(r.symbol) ?? 0) + amt);
  }
  return map;
}

/** 持股或已賣出的部位(已賣出者帶 removedDate) */
export type DividendPosition = Pick<StockItem, 'symbol' | 'shares' | 'purchaseDate' | 'trades'> & {
  removedDate?: string;
};

/**
 * 除息日當天有權領息的股數：除息日「之前」買進、除息日當天或之後才賣出。
 * 有買入紀錄時依紀錄累計；部分賣出後雙方仍帶著原始買入紀錄,故依「目前股數 / 紀錄總股數」比例分攤。
 * 沒有任何日期資訊時回傳 0(無法判斷是否有權領息)。
 */
export function sharesHeldOn(pos: DividendPosition, exDate: string): number {
  if (pos.shares <= 0) return 0;
  if (pos.removedDate && pos.removedDate.slice(0, 10) < exDate) return 0;
  const trades = (pos.trades ?? []).filter(t => t.shares > 0 && t.date);
  const total = trades.reduce((s, t) => s + t.shares, 0);
  if (total > 0) {
    const before = trades.filter(t => t.date < exDate).reduce((s, t) => s + t.shares, 0);
    return Math.round((before / total) * pos.shares * 10000) / 10000;
  }
  if (!pos.purchaseDate) return 0;
  return pos.purchaseDate < exDate ? pos.shares : 0;
}

/** 該部位最早的買入日(查詢除息資料的起點);無日期資訊回傳 null */
export function earliestBuyDate(pos: DividendPosition): string | null {
  const dates = [pos.purchaseDate, ...(pos.trades ?? []).map(t => t.date)].filter((d): d is string => !!d);
  return dates.length ? dates.sort()[0] : null;
}

/**
 * 由除息資料(每股配息)與持有部位換算自動股利紀錄:同代號所有證券戶、已賣出部位一起加總除息日當天的股數。
 * 每個代號 + 除息日一筆;當天沒有持股的除息不產生紀錄。
 */
export function buildAutoDividendRecords(
  symbol: string,
  exDividends: { date: string; dividendPerShare: number }[],
  positions: DividendPosition[],
  currency: 'TWD' | 'USD',
): DividendRecord[] {
  const own = positions.filter(p => p.symbol === symbol);
  const out: DividendRecord[] = [];
  for (const d of exDividends) {
    const shares = own.reduce((s, p) => s + sharesHeldOn(p, d.date), 0);
    if (shares <= 0) continue;
    out.push({
      id: `auto-${symbol}-${d.date}`,
      symbol, date: d.date,
      dividendPerShare: d.dividendPerShare,
      shares,
      currency, source: 'auto', type: 'cash',
    });
  }
  return out;
}

/** 同代號分散在多個證券戶時，依股數比例分攤股利 */
export function allocateDividends(
  items: StockItem[],
  bySymbol: Map<string, number>,
): Map<string, number> {
  const sharesBySymbol = new Map<string, number>();
  for (const i of items) sharesBySymbol.set(i.symbol, (sharesBySymbol.get(i.symbol) ?? 0) + i.shares);
  const out = new Map<string, number>();
  for (const i of items) {
    const total = bySymbol.get(i.symbol) ?? 0;
    const shares = sharesBySymbol.get(i.symbol) ?? 0;
    out.set(i.id, shares > 0 ? total * (i.shares / shares) : 0);
  }
  return out;
}

// ─── 到價提醒 ────────────────────────────────────────────────────────────────

export type AlertHit = 'above' | 'below' | null;

export function checkPriceAlert(item: StockItem, quote?: StockQuote): AlertHit {
  if (!quote || !quote.price) return null;
  if (item.alertAbove && quote.price >= item.alertAbove) return 'above';
  if (item.alertBelow && quote.price <= item.alertBelow) return 'below';
  return null;
}

// ─── 數量顯示 ────────────────────────────────────────────────────────────────

/** 台股顯示「X 張 Y 股」，其他市場顯示股數 */
export function formatQty(shares: number, market: Market): string {
  if (market !== '台股') return `${shares.toLocaleString()} 股`;
  const lots = Math.floor(shares / LOT_SIZE);
  const odd = shares - lots * LOT_SIZE;
  if (lots === 0) return `${odd.toLocaleString()} 股`;
  return odd > 0 ? `${lots.toLocaleString()} 張 ${odd.toLocaleString()} 股` : `${lots.toLocaleString()} 張`;
}

// ─── 開盤時間 ────────────────────────────────────────────────────────────────

// 建立帶時區的 Intl.DateTimeFormat 很慢(要載入時區資料),每個時區只建一次
const zonedFormatters = new Map<string, Intl.DateTimeFormat>();

export function zonedMinutes(now: Date, timeZone: string): { weekday: string; minutes: number } {
  let fmt = zonedFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    zonedFormatters.set(timeZone, fmt);
  }
  const parts = fmt.formatToParts(now);
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
  return { weekday: get('weekday'), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const WEEKEND = new Set(['Sat', 'Sun']);

/** 台股 09:00–13:30（台北）、美股 09:30–16:00（紐約）；未考慮國定假日 */
export function marketOpenStatus(now: Date = new Date()): { tw: boolean; us: boolean } {
  const tw = zonedMinutes(now, 'Asia/Taipei');
  const us = zonedMinutes(now, 'America/New_York');
  return {
    tw: !WEEKEND.has(tw.weekday) && tw.minutes >= 9 * 60 && tw.minutes <= 13 * 60 + 30,
    us: !WEEKEND.has(us.weekday) && us.minutes >= 9 * 60 + 30 && us.minutes <= 16 * 60,
  };
}

/** 持有的標的中，是否有任一市場正在交易 */
export function anyHeldMarketOpen(symbols: string[], now: Date = new Date()): boolean {
  const s = marketOpenStatus(now);
  return symbols.some(sym => (getMarket(sym) === '台股' ? s.tw : s.us));
}

// ─── CSV ─────────────────────────────────────────────────────────────────────

export function toCSV(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    let s = String(v);
    // 防 CSV 公式注入:文字以 = + - @ 或 tab/CR 開頭時 Excel 會當公式執行,前面加 ' 保持純文字(數字不受影響)
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map(r => r.map(esc).join(',')).join('\r\n');
}

/** 加 BOM 讓 Excel 正確辨識 UTF-8 中文 */
export function downloadCSV(filename: string, rows: (string | number)[][]): void {
  const blob = new Blob(['﻿' + toCSV(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
