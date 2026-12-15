import type {
  AssetSnapshot, DividendRecord, SoldStockItem, StockItem, StockQuote,
} from '../types';
import { isUSDPosition, toTWDRate } from './stockCalc';
import { computeMonthCashflow, type CashflowSources } from './cashflowCalc';

// ─── 淨資產 ──────────────────────────────────────────────────────────────────

export type NetWorthYear = {
  start: number;
  startDate: string;
  end: number;
  endDate: string;
  delta: number;
  /** start 為 0 或負數時無法計算成長率 */
  pct: number | null;
  /** 每月最後一筆快照(只含有資料的月份) */
  monthly: { month: number; netWorth: number }[];
  bestMonth: { month: number; delta: number } | null;
  worstMonth: { month: number; delta: number } | null;
};

/**
 * 年度淨資產:起點 = 去年最後一筆快照(沒有則用今年第一筆),
 * 終點 = 今年(進行中)的目前淨資產,或該年最後一筆快照。
 */
export function netWorthForYear(
  snapshots: AssetSnapshot[], year: number, opts: { currentNetWorth?: number; today?: string } = {},
): NetWorthYear | null {
  const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const y = String(year);
  const inYear = sorted.filter(s => s.date.startsWith(y));
  const before = sorted.filter(s => s.date < `${y}-01-01`);
  const startSnap = before[before.length - 1] ?? inYear[0];
  if (!startSnap) return null;

  const isCurrentYear = opts.today?.startsWith(y) && opts.currentNetWorth !== undefined;
  const lastInYear = inYear[inYear.length - 1];
  const end = isCurrentYear ? opts.currentNetWorth! : lastInYear?.netWorth;
  const endDate = isCurrentYear ? opts.today! : lastInYear?.date;
  // 起訖同一天(例如只有今天一筆快照)沒有比較意義
  if (end === undefined || !endDate || startSnap.date >= endDate) return null;

  const byMonth = new Map<number, number>();
  for (const s of inYear) byMonth.set(Number(s.date.slice(5, 7)), s.netWorth);
  if (isCurrentYear) byMonth.set(Number(opts.today!.slice(5, 7)), end);
  const monthly = [...byMonth.entries()].sort((a, b) => a[0] - b[0]).map(([month, netWorth]) => ({ month, netWorth }));

  // 每月變化:與前一個有資料的月份(第一個月與年度起點)比較
  let prev = startSnap.netWorth;
  const deltas = monthly.map(m => { const d = { month: m.month, delta: m.netWorth - prev }; prev = m.netWorth; return d; });
  const best = deltas.length ? deltas.reduce((a, b) => (b.delta > a.delta ? b : a)) : null;
  const worst = deltas.length ? deltas.reduce((a, b) => (b.delta < a.delta ? b : a)) : null;

  const delta = end - startSnap.netWorth;
  return {
    start: startSnap.netWorth,
    startDate: startSnap.date,
    end,
    endDate,
    delta,
    pct: startSnap.netWorth > 0 ? (delta / startSnap.netWorth) * 100 : null,
    monthly,
    bestMonth: best && best.delta > 0 ? best : null,
    worstMonth: worst && worst.delta < 0 ? worst : null,
  };
}

// ─── 收支 ────────────────────────────────────────────────────────────────────

export type CashflowYear = {
  months: number;
  /** 其中沒有收支紀錄、以固定收支推估的月數 */
  estimatedMonths: number;
  income: number;
  expense: number;
  net: number;
  /** 收入為 0 時為 null */
  savingsRate: number | null;
  monthly: { month: number; income: number; expense: number }[];
  topExpenseCategories: { name: string; amount: number }[];
};

/**
 * 年度收支:每月用 computeMonthCashflow(與收支頁、首頁同一個函式)加總。今年只算到本月。
 */
export function cashflowForYear(params: {
  year: number;
  sources: CashflowSources;
  today: string;
}): CashflowYear {
  const { year, sources, today } = params;
  const [ty, tm] = today.split('-').map(Number);
  const lastMonth = year < ty ? 12 : year === ty ? tm : 0;
  const monthly: CashflowYear['monthly'] = [];
  const categories = new Map<string, number>();
  const add = (name: string, amount: number) => {
    if (amount) categories.set(name, (categories.get(name) ?? 0) + amount);
  };

  let estimatedMonths = 0;
  for (let m = 1; m <= lastMonth; m++) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    if (!sources.monthlyRecords[key]) estimatedMonths++;
    const cf = computeMonthCashflow(sources, key);
    for (const it of cf.record.expense) add(it.customCategory || '未分類', it.amount);
    add('貸款月繳', cf.loanPayments);
    add('質押利息', cf.borrowInterest);
    add('保費', cf.premiums);
    add('一次性支出', cf.oneTimeExpense);
    monthly.push({ month: m, income: cf.income, expense: cf.expense });
  }

  const income = monthly.reduce((s, m) => s + m.income, 0);
  const expense = monthly.reduce((s, m) => s + m.expense, 0);
  return {
    months: monthly.length,
    estimatedMonths,
    income,
    expense,
    net: income - expense,
    savingsRate: income > 0 ? ((income - expense) / income) * 100 : null,
    monthly,
    topExpenseCategories: [...categories.entries()]
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5),
  };
}

// ─── 股利 ────────────────────────────────────────────────────────────────────

export type DividendYear = { total: number; count: number; bySymbol: { symbol: string; amount: number }[] };

/** 該年現金股利總額(TWD),股票股利不計 */
export function dividendsForYear(records: DividendRecord[], year: number, usdToTwd: number): DividendYear {
  const by = new Map<string, number>();
  let count = 0;
  for (const r of records) {
    if (r.type === 'stock' || !r.date.startsWith(String(year))) continue;
    const amt = r.dividendPerShare * r.shares * (r.currency === 'USD' ? usdToTwd : 1);
    by.set(r.symbol, (by.get(r.symbol) ?? 0) + amt);
    count++;
  }
  const bySymbol = [...by.entries()].map(([symbol, amount]) => ({ symbol, amount })).sort((a, b) => b.amount - a.amount);
  return { total: bySymbol.reduce((s, x) => s + x.amount, 0), count, bySymbol };
}

// ─── 已實現損益 ──────────────────────────────────────────────────────────────

export type RealizedYear = { total: number; trades: { symbol: string; profit: number; date: string; estimated: boolean }[] };

/** 該年賣出/移除持股的已實現損益(TWD);舊版直接移除者以移除當下市價估算 */
export function realizedForYear(sold: SoldStockItem[], year: number, usdToTwd: number): RealizedYear {
  const trades: RealizedYear['trades'] = [];
  for (const s of sold) {
    const date = s.removedDate.slice(0, 10);
    if (!date.startsWith(String(year)) || s.exitPrice === undefined) continue;
    const rate = (s.exitCurrency ? s.exitCurrency === 'USD' : isUSDPosition(s.symbol)) ? usdToTwd : 1;
    const proceeds = s.shares * s.exitPrice - (s.sellFee ?? 0) - (s.sellTax ?? 0);
    trades.push({ symbol: s.symbol, profit: (proceeds - s.avgCost) * rate, date, estimated: s.kind !== 'sell' });
  }
  trades.sort((a, b) => b.profit - a.profit);
  return { total: trades.reduce((s, t) => s + t.profit, 0), trades };
}

// ─── 持股年度表現 ────────────────────────────────────────────────────────────

export type HoldingYear = { id: string; symbol: string; pct: number; profitTWD: number; basis: 'year-start' | 'cost' | 'mixed' };

/**
 * 目前持股的年度報酬:今年才買的以成本為基準,其餘以年初價格為基準。
 * 同一代號跨帳戶合併為一筆;basis 'mixed' 表示部分部位今年才買入。
 * startPrices:symbol → 年初收盤價(原幣別);endPrice 預設用即時報價。
 */
export function holdingsForYear(params: {
  stocks: StockItem[];
  quotes: Record<string, StockQuote>;
  startPrices: Record<string, number>;
  endPrices?: Record<string, number>;
  year: number;
  usdToTwd: number;
}): HoldingYear[] {
  const { stocks, quotes, startPrices, endPrices, year, usdToTwd } = params;
  // 不同帳戶的同一檔股票合併計算(基準與期末市值加總)
  const bySymbol = new Map<string, { id: string; base: number; end: number; rate: number; anyCost: boolean; anyStart: boolean }>();
  for (const it of stocks) {
    if (it.shares <= 0) continue;
    const endPrice = endPrices?.[it.symbol] ?? quotes[it.symbol]?.price;
    if (!endPrice) continue;
    const rate = toTWDRate(it.symbol, quotes[it.symbol], usdToTwd);
    const boughtThisYear = !!it.purchaseDate && it.purchaseDate >= `${year}-01-01`;
    const startPrice = startPrices[it.symbol];
    const useCost = boughtThisYear || !startPrice;
    const baseValue = useCost ? it.avgCost : startPrice * it.shares;
    if (baseValue <= 0) continue;
    const endValue = endPrice * it.shares;
    const agg = bySymbol.get(it.symbol);
    if (agg) {
      agg.base += baseValue;
      agg.end += endValue;
      agg.anyCost ||= useCost;
      agg.anyStart ||= !useCost;
    } else {
      bySymbol.set(it.symbol, { id: it.id, base: baseValue, end: endValue, rate, anyCost: useCost, anyStart: !useCost });
    }
  }
  const out: HoldingYear[] = [];
  for (const [symbol, a] of bySymbol) {
    out.push({
      id: a.id,
      symbol,
      pct: ((a.end - a.base) / a.base) * 100,
      profitTWD: (a.end - a.base) * a.rate,
      basis: a.anyCost ? (a.anyStart ? 'mixed' : 'cost') : 'year-start',
    });
  }
  return out.sort((a, b) => b.pct - a.pct);
}
