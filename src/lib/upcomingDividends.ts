import type { DividendRecord } from '../types';
import { addMonthsToDateStr } from './dateUtils';

/** 已公告的下一次除息(伺服器端彙整):金額未公告時 dividendPerShare 為 null */
export type AnnouncedDividend = {
  exDate: string;          // 除息日 YYYY-MM-DD
  payDate?: string;        // 發放日(美股 Yahoo 有時提供)
  dividendPerShare: number | null;
};

/** 民國日期 1151210 → 2026-12-10;格式不符回傳 null */
export function parseRocDate(s: string | undefined): string | null {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec((s ?? '').trim());
  if (!m) return null;
  return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
}

function positiveOrNull(s: string | undefined): number | null {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** 同代號有多筆時保留最早的(下一次) */
function keepEarliest(map: Map<string, AnnouncedDividend>, code: string, entry: AnnouncedDividend) {
  const prev = map.get(code);
  if (!prev || entry.exDate < prev.exDate) map.set(code, entry);
}

/** 證交所「除權除息預告表」(TWT48U_ALL),只取含「息」者 */
export function parseTwseExDividends(
  rows: { Date?: string; Code?: string; Exdividend?: string; CashDividend?: string }[],
): Map<string, AnnouncedDividend> {
  const map = new Map<string, AnnouncedDividend>();
  for (const r of rows) {
    const exDate = parseRocDate(r.Date);
    if (!exDate || !r.Code || !r.Exdividend?.includes('息')) continue;
    keepEarliest(map, r.Code.trim(), { exDate, dividendPerShare: positiveOrNull(r.CashDividend) });
  }
  return map;
}

/** 櫃買中心「除權除息預告」(tpex_exright_prepost),只取含「息」者 */
export function parseTpexExDividends(
  rows: { ExRrightsExDividendDate?: string; SecuritiesCompanyCode?: string; ExRrightsExDividend?: string; CashDividend?: string }[],
): Map<string, AnnouncedDividend> {
  const map = new Map<string, AnnouncedDividend>();
  for (const r of rows) {
    const exDate = parseRocDate(r.ExRrightsExDividendDate);
    if (!exDate || !r.SecuritiesCompanyCode || !r.ExRrightsExDividend?.includes('息')) continue;
    keepEarliest(map, r.SecuritiesCompanyCode.trim(), { exDate, dividendPerShare: positiveOrNull(r.CashDividend) });
  }
  return map;
}

export type NextDividend = {
  symbol: string;
  exDate: string;
  payDate?: string;
  dividendPerShare: number | null;
  shares: number;
  /** 原幣別金額;每股配息未知時為 null */
  amount: number | null;
  currency: 'TWD' | 'USD';
  /** announced = 已公告除息日;estimated = 依去年同期推估 */
  status: 'announced' | 'estimated';
};

export type PastDividend = { date: string; dividendPerShare: number };

/**
 * 推估用的除息歷史:市場資料(不論何時買進)+ 自己該代號的現金股利紀錄(市場資料抓不到時的備援)。
 * 同一除息日以市場資料為準。
 */
export function mergeDividendHistory(
  symbol: string, market: PastDividend[] | undefined, records: DividendRecord[],
): PastDividend[] {
  const byDate = new Map<string, PastDividend>();
  for (const r of records) {
    if (r.symbol === symbol && r.type !== 'stock' && r.dividendPerShare > 0) {
      byDate.set(r.date, { date: r.date, dividendPerShare: r.dividendPerShare });
    }
  }
  for (const m of market ?? []) if (m.dividendPerShare > 0) byDate.set(m.date, m);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * 下一次配息(projectDividends 的第一筆)。都沒有資料回傳 null。
 */
export function nextDividendFor(
  symbol: string,
  shares: number,
  currency: 'TWD' | 'USD',
  history: PastDividend[],
  announced: AnnouncedDividend | undefined,
  today: string,
): NextDividend | null {
  return projectDividends(symbol, shares, currency, history, announced, today, 12)[0] ?? null;
}

/**
 * 推估未來 horizonMonths 個月內的每一次配息(依日期排序):
 *  - 過去約 15 個月內的除息日 + 1 年、+ 2 年(每個月最多一筆;今年該月已除息者不重複)
 *  - 已公告且尚未過的除息日取代同期(前後 25 天內)的推估
 *  - 每股金額:公告有就用公告;否則季配以上用最近一次,半年配、年配用去年同期
 * 股數為目前持有股數(各證券戶加總)。
 */
export function projectDividends(
  symbol: string,
  shares: number,
  currency: 'TWD' | 'USD',
  history: PastDividend[],
  announced: AnnouncedDividend | undefined,
  today: string,
  horizonMonths: number,
): NextDividend[] {
  if (shares <= 0) return [];
  const past = history
    .filter(r => r.dividendPerShare > 0 && r.date < today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latestDps = past.length ? past[past.length - 1].dividendPerShare : null;
  const make = (exDate: string, dps: number | null, status: NextDividend['status'], payDate?: string): NextDividend => ({
    symbol, exDate, payDate, dividendPerShare: dps, shares,
    amount: dps !== null ? dps * shares : null, currency, status,
  });

  // 每股金額估算:季配以上(近一年 ≥ 3 次)用最近一次,較能反映趨勢;
  // 半年配、年配各期金額常不同(如 0050 一月較多),用去年同期(最接近 目標日 − 1 年)那次
  const yearAgo = addMonthsToDateStr(today, -12);
  const frequent = past.filter(r => r.date > yearAgo).length >= 3;
  // 一年中的季節距離(天,0~182),跨年循環
  const seasonGap = (a: string, b: string) => {
    const days = Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000 % 365.25;
    return Math.min(days, 365.25 - days);
  };
  const estimateDps = (target: string): number | null => {
    if (frequent || past.length === 0) return latestDps;
    // 同季節(相差 45 天內)取最近一年那次;都不同季節則取季節最接近者
    let best = past[0];
    for (const r of past) {
      const g = seasonGap(r.date, target), bg = seasonGap(best.date, target);
      if (g < bg - 45 || (Math.abs(g - bg) <= 45 && r.date > best.date)) best = r;
    }
    return best.dividendPerShare;
  };

  const horizon = addMonthsToDateStr(today, horizonMonths);
  const recentFrom = addMonthsToDateStr(today, -15);
  // 已經有紀錄的月份不重複推估;每個月最多一筆(取最早)
  const known = new Set(past.map(r => r.date.slice(0, 7)));
  const byMonth = new Map<string, string>();
  for (const r of past) {
    if (r.date < recentFrom) continue;
    for (const k of [12, 24]) {
      const d = addMonthsToDateStr(r.date, k);
      const ym = d.slice(0, 7);
      if (d < today || d > horizon || known.has(ym)) continue;
      const prev = byMonth.get(ym);
      if (!prev || d < prev) byMonth.set(ym, d);
    }
  }
  let dates = [...byMonth.values()];

  const out: NextDividend[] = [];
  if (announced && announced.exDate >= today) {
    const near = (d: string) => Math.abs(Date.parse(d) - Date.parse(announced.exDate)) <= 25 * 86_400_000;
    dates = dates.filter(d => !near(d));
    out.push(make(announced.exDate, announced.dividendPerShare ?? estimateDps(announced.exDate), 'announced', announced.payDate));
  }
  for (const d of dates) out.push(make(d, estimateDps(d), 'estimated'));
  return out.sort((a, b) => a.exDate.localeCompare(b.exDate));
}

/** 持股(各證券戶加總)未來 horizonMonths 個月內每一次配息的推估,依日期排序 */
export function projectPortfolioDividends(
  stocks: { symbol: string; shares: number }[],
  currencyOf: (symbol: string) => 'TWD' | 'USD',
  records: DividendRecord[],
  data: { announced: Record<string, AnnouncedDividend>; history: Record<string, PastDividend[]> },
  today: string,
  horizonMonths: number,
): NextDividend[] {
  const shares = new Map<string, number>();
  for (const s of stocks) shares.set(s.symbol, (shares.get(s.symbol) ?? 0) + s.shares);
  return [...shares]
    .flatMap(([symbol, n]) => projectDividends(
      symbol, n, currencyOf(symbol),
      mergeDividendHistory(symbol, data.history[symbol], records),
      data.announced[symbol], today, horizonMonths,
    ))
    .sort((a, b) => a.exDate.localeCompare(b.exDate) || a.symbol.localeCompare(b.symbol));
}

/** 原幣金額換算 TWD;每股配息未知回 null */
export function dividendAmountTWD(n: NextDividend, usdToTwd: number): number | null {
  return n.amount === null ? null : n.amount * (n.currency === 'USD' ? usdToTwd : 1);
}
