import type { AssetSnapshot } from '../types';

/**
 * 淨值變動拆解:把兩筆快照之間的淨值變化,拆成「存款、股價漲跌、買賣股票、其他投資、
 * 固定資產、應收款、負債」等來源,回答「這段期間淨值變多/變少,主要是因為什麼」。
 *
 * 限制(畫面上要照實說明):
 * - 快照只存每檔持股的「市值」,沒有存股數。同一筆持股加碼或減碼時,
 *   市值變化會被算成「股價漲跌」,所以股價這一項是估計值。
 * - 舊快照(2026-12 以前)或雲端列表尚未載入細項時,沒有個股明細,股票併在「投資」裡。
 */

export type DriverKey =
  | 'cash' | 'stockPrice' | 'stockTrade' | 'stocks' | 'investment'
  | 'fixed' | 'receivable' | 'otherAssets' | 'debt';

export type Driver = { key: DriverKey; label: string; delta: number };

export type ChangeExplanation = {
  from: AssetSnapshot;
  to: AssetSnapshot;
  /** 淨值變化(to − from) */
  total: number;
  /** 依影響大小排序,不含 0 */
  drivers: Driver[];
  /** 股價漲跌是否為估計值(有個股明細時才拆得出來) */
  stockPriceEstimated: boolean;
};

const AUTO_STOCKS_KEY = 'auto-stocks';

/** 快照中的股票總市值;沒有細項時回傳 null(無法和其他投資分開) */
function stockValue(s: AssetSnapshot): number | null {
  if (!s.detail) return null;
  const line = s.detail.as.find(l => l.k === AUTO_STOCKS_KEY);
  if (line) return line.a;
  // 有細項但沒有股票列:代表當天沒有持股
  return s.detail.st.reduce((sum, l) => sum + l.a, 0);
}

const num = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

export function explainChange(from: AssetSnapshot, to: AssetSnapshot): ChangeExplanation {
  const drivers: Driver[] = [];
  const push = (key: DriverKey, label: string, delta: number) => {
    const d = Math.round(delta);
    if (d !== 0) drivers.push({ key, label, delta: d });
  };

  const cashDelta = num(to.liquid) - num(from.liquid);
  push('cash', '存款與現金', cashDelta);

  const sFrom = stockValue(from);
  const sTo = stockValue(to);
  const investDelta = num(to.investment) - num(from.investment);
  let stockPriceEstimated = false;

  if (sFrom !== null && sTo !== null) {
    const stockDelta = sTo - sFrom;
    // 兩次都持有的個股:市值變化視為股價漲跌;新買進/全部賣出視為買賣
    const before = new Map(from.detail!.st.map(l => [l.k, l.a]));
    let price = 0;
    let trade = 0;
    for (const l of to.detail!.st) {
      const b = before.get(l.k);
      if (b === undefined) trade += l.a;
      else { price += l.a - b; before.delete(l.k); }
    }
    for (const b of before.values()) trade -= b;
    // 個股明細有上限或匯率差異時,把差額併入股價漲跌,讓加總一致
    price += stockDelta - (price + trade);
    push('stockPrice', '股價漲跌', price);
    push('stockTrade', trade > 0 ? '買進股票' : '賣出股票', trade);
    stockPriceEstimated = true;
    push('investment', '其他投資', investDelta - stockDelta);
  } else {
    push('investment', '投資(含股票)', investDelta);
  }

  push('fixed', '固定資產', num(to.fixed) - num(from.fixed));
  push('receivable', '應收款', num(to.receivable) - num(from.receivable));

  const assetsDelta = to.totalAssets - from.totalAssets;
  const categorized = cashDelta + investDelta
    + (num(to.fixed) - num(from.fixed)) + (num(to.receivable) - num(from.receivable));
  push('otherAssets', '其他資產', assetsDelta - categorized);

  // 負債減少 → 淨值增加
  const debtDelta = -(to.totalLiabilities - from.totalLiabilities);
  push('debt', debtDelta > 0 ? '負債減少' : '負債增加', debtDelta);

  drivers.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    from, to,
    total: Math.round(to.netWorth - from.netWorth),
    drivers,
    stockPriceEstimated,
  };
}

/** 依日期排序(不改原陣列) */
function byDate(snapshots: AssetSnapshot[]): AssetSnapshot[] {
  return [...snapshots].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** 期間首尾比較;少於 2 筆回傳 null */
export function explainPeriod(snapshots: AssetSnapshot[]): ChangeExplanation | null {
  if (snapshots.length < 2) return null;
  const sorted = byDate(snapshots);
  return explainChange(sorted[0], sorted[sorted.length - 1]);
}

export type MonthChange = ChangeExplanation & { month: string };

/**
 * 變動最大的月份:每月以「當月最後一筆」對比「上個月最後一筆」;
 * 第一個月沒有上個月可比,用當月第一筆當起點。
 * 期間內不到 2 個月、或變動都是 0 時回傳 null(沒有值得標出的月份)。
 */
export function biggestMonthChange(snapshots: AssetSnapshot[]): MonthChange | null {
  const sorted = byDate(snapshots);
  const months = new Map<string, { first: AssetSnapshot; last: AssetSnapshot }>();
  for (const s of sorted) {
    const m = s.date.slice(0, 7);
    const cur = months.get(m);
    if (cur) cur.last = s;
    else months.set(m, { first: s, last: s });
  }
  if (months.size < 2) return null;

  let best: MonthChange | null = null;
  let prevLast: AssetSnapshot | null = null;
  for (const [month, { first, last }] of months) {
    const base: AssetSnapshot = prevLast ?? first;
    if (base !== last) {
      const exp = explainChange(base, last);
      if (exp.total !== 0 && (!best || Math.abs(exp.total) > Math.abs(best.total))) {
        best = { ...exp, month };
      }
    }
    prevLast = last;
  }
  return best;
}
