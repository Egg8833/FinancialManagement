"use client";

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  CalendarRange, Download, FileText, TrendingUp, TrendingDown, PiggyBank, Coins, Receipt,
  Trophy, ThumbsDown, Target, HeartPulse, Sparkles, ChevronLeft, ChevronRight,
  Scale,
} from 'lucide-react';
import { useAssetContext } from '../../context/AssetContext';
import { usePortfolioSummary, useGoals } from '../../context/AppContext';
import { useStockContext } from '../../context/StockContext';
import { useCashflowSources } from '../../hooks/useCashflowSources';
import { useInterestIncome } from '../../hooks/useInterestIncome';
import { useBillsContext } from '../../context/BillsContext';
import { domesticDividends } from '../../lib/dividendTax';
import { premiumsByMonth } from '../../lib/insurance';
import { TaxHelperCard } from '../../components/review/TaxHelperCard';
import { useLoanContext } from '../../context/LoanContext';
import { useCashFlowContext } from '../../context/CashFlowContext';
import { useSettingsContext } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../lib/utils';
import { localDateStr } from '../../lib/dateUtils';
import { positionTWD } from '../../lib/stockCalc';
import { resolveCurrentAmount } from '../../lib/goalUtils';
import {
  cashflowForYear, dividendsForYear, holdingsForYear, netWorthForYear, realizedForYear,
} from '../../lib/annualReview';
import { ChartSkeleton } from '../../components/ui/Skeleton';
import { downloadShareImage, type ShareImageInput } from '../../components/review/shareImage';
import { StatCard, Section } from '../../components/review/ReviewParts';
import { annualDebtCost } from '../../lib/annualDebtCost';

const ReviewNetWorthChart = dynamic(
  () => import('../../components/review/ReviewNetWorthChart').then(m => ({ default: m.ReviewNetWorthChart })),
  { loading: () => <ChartSkeleton height="h-56" />, ssr: false },
);

const short = (s: string) => s.replace(/\.TWO?$/, '');
const pctStr = (n: number, digits = 1) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;

/** 年初(或年底)收盤價:取區間內第一筆或最後一筆 */
async function fetchClose(symbol: string, from: string, to: string, pick: 'first' | 'last'): Promise<number | null> {
  try {
    const res = await fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&period1=${from}&period2=${to}`);
    if (!res.ok) return null;
    const bars = (await res.json()) as { date: string; close: number }[];
    if (!bars.length) return null;
    return (pick === 'first' ? bars[0] : bars[bars.length - 1]).close;
  } catch {
    return null;
  }
}

export default function AnnualReviewPage() {
  const { showValues, usdToTwd } = useSettingsContext();
  const { snapshots, assets } = useAssetContext();
  const { netWorth, assetsLoading } = usePortfolioSummary();
  const { goals } = useGoals();
  const { stockItems, stockQuotes, dividendRecords, soldStocks } = useStockContext();
  const { allStakingItems, allLoans } = useLoanContext();
  const { annualEntries } = useCashFlowContext();
  const { toast } = useToast();

  const today = localDateStr();
  const thisYear = Number(today.slice(0, 4));
  // 1 月時預設看剛結束的去年
  const [year, setYear] = useState(() => (Number(today.slice(5, 7)) === 1 ? thisYear - 1 : thisYear));

  const firstYear = useMemo(() => {
    const years = [
      ...snapshots.map(s => Number(s.date.slice(0, 4))),
      ...annualEntries.map(e => e.year),
      ...dividendRecords.map(r => Number(r.date.slice(0, 4))),
    ].filter(Number.isFinite);
    return Math.min(thisYear, ...years);
  }, [snapshots, annualEntries, dividendRecords, thisYear]);

  const fmt = (n: number) => formatCurrency(n, showValues);
  const signed = (n: number) => (showValues ? `${n >= 0 ? '+' : '−'}${formatCurrency(Math.abs(n), true)}` : '****');

  const nw = useMemo(
    () => netWorthForYear(snapshots, year, { currentNetWorth: netWorth, today }),
    [snapshots, year, netWorth, today],
  );
  const cashflowSources = useCashflowSources();
  const cf = useMemo(() => cashflowForYear({ year, today, sources: cashflowSources }), [year, today, cashflowSources]);
  const div = useMemo(() => dividendsForYear(dividendRecords, year, usdToTwd), [dividendRecords, year, usdToTwd]);
  const realized = useMemo(() => realizedForYear(soldStocks, year, usdToTwd), [soldStocks, year, usdToTwd]);
  // 借款利息:今年用「截至今天」,與已除息的股利同一基準;往年用全年
  const debtCost = useMemo(() => annualDebtCost(allStakingItems, allLoans, year, today), [allStakingItems, allLoans, year, today]);
  const interest = useMemo(() => {
    const c = debtCost;
    const isNow = year === Number(today.slice(0, 4));
    const pledge = isNow ? c.pledgeInterestToDate : c.pledgeInterest;
    const loan = isNow ? c.loanInterestToDate : c.loanInterest;
    return { pledge, loan, total: pledge + loan, any: c.pledge.length + c.loans.length > 0 };
  }, [debtCost, year, today]);

  // 報稅小幫手:全年度數字(股利、保費、貸款利息、存款利息估算)
  const { insurancePolicies } = useBillsContext();
  const monthlyInterestIncome = useInterestIncome();
  const taxData = useMemo(() => ({
    dividends: domesticDividends(dividendRecords, year),
    interestIncome: Math.round(monthlyInterestIncome * 12),
    insurancePremiums: premiumsByMonth(insurancePolicies, year).reduce((s, v) => s + v, 0),
    loans: debtCost.loans.filter(l => l.interest > 0).map(l => ({ id: l.id, name: l.name, interest: Math.round(l.interest) })),
  }), [dividendRecords, year, monthlyInterestIncome, insurancePolicies, debtCost]);

  // 持股年度表現:抓年初(與過去年度的年底)收盤價
  const [prices, setPrices] = useState<{ year: number; start: Record<string, number>; end?: Record<string, number> } | null>(null);
  const symbolsKey = useMemo(() => Array.from(new Set(stockItems.map(s => s.symbol))).sort().join(','), [stockItems]);
  useEffect(() => {
    if (!symbolsKey) return;
    let cancelled = false;
    const symbols = symbolsKey.split(',');
    const isPast = year < thisYear;
    (async () => {
      const start: Record<string, number> = {};
      const end: Record<string, number> = {};
      await Promise.all(symbols.map(async sym => {
        const s = await fetchClose(sym, `${year}-01-01`, `${year}-01-20`, 'first');
        if (s) start[sym] = s;
        if (isPast) {
          const e = await fetchClose(sym, `${year}-12-10`, `${year}-12-31`, 'last');
          if (e) end[sym] = e;
        }
      }));
      if (!cancelled) setPrices({ year, start, end: isPast ? end : undefined });
    })();
    return () => { cancelled = true; };
  }, [symbolsKey, year, thisYear]);

  const holdings = useMemo(() => {
    if (!prices || prices.year !== year) return null;
    return holdingsForYear({
      stocks: stockItems, quotes: stockQuotes, startPrices: prices.start, endPrices: prices.end, year, usdToTwd,
    });
  }, [prices, year, stockItems, stockQuotes, usdToTwd]);
  const winners = useMemo(() => holdings?.filter(h => h.pct > 0).slice(0, 3) ?? [], [holdings]);
  const losers = holdings ? [...holdings].reverse().filter(h => h.pct < 0).slice(0, 3) : [];

  const healthChange = useMemo(() => {
    const inYear = snapshots.filter(s => s.date.startsWith(String(year)) && typeof s.healthScore === 'number')
      .sort((a, b) => a.date.localeCompare(b.date));
    if (inYear.length < 2) return null;
    return { from: inYear[0].healthScore!, to: inYear[inYear.length - 1].healthScore! };
  }, [snapshots, year]);

  const goalStats = useMemo(() => {
    const stockValues: Record<string, number> = {};
    for (const it of stockItems) stockValues[it.id] = positionTWD(it, stockQuotes[it.symbol], usdToTwd).valueTWD;
    const done = goals.filter(g => g.targetAmount > 0 && resolveCurrentAmount(g, assets, stockValues, netWorth) >= g.targetAmount);
    return { total: goals.length, done };
  }, [goals, assets, stockItems, stockQuotes, usdToTwd, netWorth]);

  // 亮點文字
  const highlights = useMemo(() => {
    const out: string[] = [];
    if (nw && nw.delta > 0) out.push(`淨資產成長 ${nw.pct !== null ? pctStr(nw.pct) : formatCurrency(nw.delta, showValues)}`);
    if (nw?.bestMonth) out.push(`${nw.bestMonth.month} 月是淨資產增加最多的月份`);
    if (cf.savingsRate !== null && cf.savingsRate >= 20) out.push(`儲蓄率 ${cf.savingsRate.toFixed(0)}%,超過建議的 20%`);
    if (div.total > 0) out.push(`全年領到 ${div.count} 筆現金股利${div.bySymbol[0] ? `,最多來自 ${short(div.bySymbol[0].symbol)}` : ''}`);
    if (winners[0]) out.push(`表現最好的持股是 ${short(winners[0].symbol)}(${pctStr(winners[0].pct)})`);
    if (goalStats.done.length) out.push(`已達成 ${goalStats.done.length} 個財務目標`);
    if (healthChange && healthChange.to > healthChange.from) out.push(`財務健康分數從 ${healthChange.from} 進步到 ${healthChange.to}`);
    return out;
    // 依 showValues 遮蔽金額:切換「隱藏金額」時亮點文字也要跟著重算
  }, [nw, cf, div, winners, goalStats, healthChange, showValues]);

  const handleShare = async () => {
    const tone = (n: number) => (n > 0 ? 'up' as const : n < 0 ? 'down' as const : 'neutral' as const);
    // 隱藏金額時分享圖只放百分比與筆數,不洩漏金額
    const money = (n: number) => (showValues ? formatCurrency(n, true) : '—');
    // 主標:有淨資產資料用成長率,否則改用儲蓄率
    const head = nw
      ? {
          headline: '淨資產成長',
          headlineValue: nw.pct !== null ? pctStr(nw.pct) : showValues ? signed(nw.delta) : '—',
          headlineTone: tone(nw.delta),
          subline: showValues ? `${formatCurrency(nw.start, true)} → ${formatCurrency(nw.end, true)}` : undefined,
        }
      : {
          headline: '全年儲蓄率',
          headlineValue: cf.savingsRate !== null ? `${cf.savingsRate.toFixed(1)}%` : '—',
          headlineTone: cf.savingsRate !== null ? tone(cf.savingsRate) : 'neutral' as const,
          subline: cf.months ? `統計 ${cf.months} 個月的收入與支出` : undefined,
        };
    const input: ShareImageInput = {
      year,
      ...head,
      stats: [
        // 主標已是儲蓄率時,第一格改放全年收入,避免重複
        nw
          ? { label: '儲蓄率', value: cf.savingsRate !== null ? `${cf.savingsRate.toFixed(1)}%` : '—', tone: cf.savingsRate !== null ? tone(cf.savingsRate) : 'neutral' }
          : { label: '全年收入', value: money(cf.income) },
        { label: '全年結餘', value: money(cf.net), tone: tone(cf.net) },
        { label: '現金股利', value: !div.count ? '—' : showValues ? money(div.total) : `${div.count} 筆` },
        { label: '已實現損益', value: showValues ? (realized.trades.length ? signed(realized.total) : '—') : `${realized.trades.length} 筆`, tone: tone(realized.total) },
        { label: '最佳持股', value: winners[0] ? `${short(winners[0].symbol)} ${pctStr(winners[0].pct)}` : '—' },
        { label: '財務目標', value: `${goalStats.done.length} / ${goalStats.total} 達成` },
      ],
      highlights: (nw ? highlights.slice(1) : highlights).slice(0, 3),
    };
    try {
      await downloadShareImage(input, `compass-${year}-review.png`);
      toast('已下載分享圖');
    } catch {
      toast('產生分享圖失敗,請再試一次', 'error');
    }
  };

  const isCurrentYear = year === thisYear;
  const noData = !nw && cf.months === 0 && div.count === 0 && realized.trades.length === 0;

  return (
    <div className="space-y-6 pb-4">
      {/* 標題列 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 text-sm font-semibold">
            <CalendarRange className="w-4 h-4" />年度回顧
          </div>
          <div className="flex items-center gap-2 mt-1">
            <button
              onClick={() => setYear(y => y - 1)} disabled={year <= firstYear}
              className="no-print p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30"
              aria-label="上一年"
            ><ChevronLeft className="w-5 h-5" /></button>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{year} 年度回顧</h1>
            <button
              onClick={() => setYear(y => y + 1)} disabled={year >= thisYear}
              className="no-print p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30"
              aria-label="下一年"
            ><ChevronRight className="w-5 h-5" /></button>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {isCurrentYear ? `統計至 ${Number(today.slice(5, 7))}/${Number(today.slice(8, 10))},年底前數字會持續更新` : '全年完整統計'}
          </p>
        </div>
        <div className="no-print flex gap-2">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50"
          >
            <FileText className="w-4 h-4" />匯出 PDF
          </button>
          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 shadow-sm"
          >
            <Download className="w-4 h-4" />下載分享圖
          </button>
        </div>
      </div>

      {assetsLoading ? (
        <ChartSkeleton height="h-64" />
      ) : noData ? (
        <div className="bg-white border border-dashed border-gray-200 rounded-2xl p-10 text-center">
          <p className="font-semibold text-gray-800">{year} 年還沒有足夠的資料</p>
          <p className="text-sm text-gray-500 mt-1">系統每天會自動記錄一次資產快照,收支與股利也會累積進來。</p>
          <Link href="/" className="inline-block mt-4 text-sm font-semibold text-indigo-600 hover:underline">回到總覽</Link>
        </div>
      ) : (
        <>
          {/* 主視覺:淨資產 */}
          {/* 主視覺固定用深色漸層(不跟隨主題色階,否則深色模式會被映射成淺色) */}
          <div
            className="keep-white relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-lg break-inside-avoid"
            style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 50%, #6d28d9 100%)', printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
          >
            <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10 blur-2xl" aria-hidden />
            <p className="text-sm font-medium text-white/80">淨資產變化</p>
            {nw ? (
              <>
                <p className="mt-2 text-4xl sm:text-5xl font-extrabold tabular-nums">
                  {signed(nw.delta)}
                  {nw.pct !== null && <span className="ml-3 text-xl sm:text-2xl font-bold text-white/90">{pctStr(nw.pct)}</span>}
                </p>
                <p className="mt-2 text-sm text-white/80 tabular-nums">
                  {fmt(nw.start)}（{nw.startDate}）→ {fmt(nw.end)}（{isCurrentYear ? '今天' : nw.endDate}）
                </p>
              </>
            ) : (
              <p className="mt-2 text-white/80 text-sm">資產快照累積中:系統每天自動記錄一次,過幾天就能看到這一年的變化。</p>
            )}
            {highlights.length > 0 && (
              <ul className="mt-5 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                {highlights.slice(0, 6).map(h => (
                  <li key={h} className="flex items-start gap-2"><Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-amber-300" />{h}</li>
                ))}
              </ul>
            )}
          </div>

          {/* 數據格 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={<PiggyBank className="w-4 h-4 text-indigo-500" />}
              label={`儲蓄率（${cf.months} 個月）`}
              value={cf.savingsRate !== null ? `${cf.savingsRate.toFixed(1)}%` : '—'}
              tone={cf.savingsRate === null ? 'neutral' : cf.savingsRate >= 0 ? 'good' : 'bad'}
              sub={<>收入 {fmt(cf.income)}・支出 {fmt(cf.expense)}</>}
            />
            <StatCard
              icon={<Receipt className="w-4 h-4 text-sky-500" />}
              label="全年結餘"
              value={signed(cf.net)}
              tone={cf.net >= 0 ? 'good' : 'bad'}
              sub={cf.months > 0 ? <>平均每月 {signed(cf.net / cf.months)}</> : undefined}
            />
            <StatCard
              icon={<Coins className="w-4 h-4 text-amber-500" />}
              label="現金股利"
              value={fmt(div.total)}
              sub={div.count ? <>{div.count} 筆・平均每月 {fmt(div.total / 12)}</> : '尚無股利紀錄'}
            />
            <StatCard
              icon={realized.total >= 0 ? <TrendingUp className="w-4 h-4 text-rose-500" /> : <TrendingDown className="w-4 h-4 text-emerald-500" />}
              label="已實現損益"
              value={realized.trades.length ? signed(realized.total) : '—'}
              sub={realized.trades.length
                ? <>{realized.trades.length} 筆賣出{realized.trades.some(t => t.estimated) ? '(部分為估算)' : ''}</>
                : '今年沒有賣出紀錄'}
            />
          </div>

          {nw && nw.monthly.length >= 2 && (
            <Section title="淨資產走勢" icon={<TrendingUp className="w-4 h-4 text-indigo-500" />}>
              <ReviewNetWorthChart data={nw.monthly} showValues={showValues} />
              <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-xs text-gray-500">
                {nw.bestMonth && <span>最佳月份：<b className="text-emerald-600">{nw.bestMonth.month} 月 {signed(nw.bestMonth.delta)}</b></span>}
                {nw.worstMonth && <span>最差月份：<b className="text-rose-600">{nw.worstMonth.month} 月 {signed(nw.worstMonth.delta)}</b></span>}
              </div>
            </Section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Section title="表現最好的持股" icon={<Trophy className="w-4 h-4 text-amber-500" />}>
              {!stockItems.length ? (
                <p className="text-sm text-gray-400">尚未加入持股</p>
              ) : !holdings ? (
                <p className="text-sm text-gray-400">正在抓取年初股價…</p>
              ) : winners.length ? (
                <ul className="divide-y divide-gray-100">
                  {winners.map(h => (
                    <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                      <span className="font-semibold text-gray-900">{short(h.symbol)}
                        {h.basis === 'cost' && <span className="ml-1.5 text-[10px] text-gray-400">今年買入</span>}
                      </span>
                      <span className="tabular-nums">
                        <b className="text-rose-600">{pctStr(h.pct)}</b>
                        <span className="ml-2 text-gray-500">{signed(h.profitTWD)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-gray-400">今年沒有上漲的持股</p>}
            </Section>

            <Section title="表現最差的持股" icon={<ThumbsDown className="w-4 h-4 text-gray-400" />}>
              {!stockItems.length ? (
                <p className="text-sm text-gray-400">尚未加入持股</p>
              ) : !holdings ? (
                <p className="text-sm text-gray-400">正在抓取年初股價…</p>
              ) : losers.length ? (
                <ul className="divide-y divide-gray-100">
                  {losers.map(h => (
                    <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                      <span className="font-semibold text-gray-900">{short(h.symbol)}
                        {h.basis === 'cost' && <span className="ml-1.5 text-[10px] text-gray-400">今年買入</span>}
                      </span>
                      <span className="tabular-nums">
                        <b className="text-emerald-600">{pctStr(h.pct)}</b>
                        <span className="ml-2 text-gray-500">{signed(h.profitTWD)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-gray-400">今年所有持股都沒有下跌 🎉</p>}
            </Section>

            <Section title="股利來源" icon={<Coins className="w-4 h-4 text-amber-500" />}>
              {div.bySymbol.length ? (
                <ul className="space-y-2">
                  {div.bySymbol.slice(0, 5).map(d => (
                    <li key={d.symbol} className="text-sm">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-900">{short(d.symbol)}</span>
                        <span className="tabular-nums text-gray-700">{fmt(d.amount)}</span>
                      </div>
                      <div className="h-1.5 mt-1 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${(d.amount / div.total) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-gray-400">今年還沒有股利紀錄</p>}
            </Section>

            <Section title="股利 vs 借款利息" icon={<Scale className="w-4 h-4 text-indigo-500" />}>
              {interest.any || div.total > 0 ? (
                <div className="space-y-2 text-sm tabular-nums">
                  <div className="flex justify-between"><span className="text-gray-600">股利收入</span><span className="font-semibold text-emerald-600">{fmt(div.total)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-600">質押利息</span><span className="font-semibold text-rose-600">−{fmt(interest.pledge)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-600">信貸利息</span><span className="font-semibold text-rose-600">−{fmt(interest.loan)}</span></div>
                  <div className="flex justify-between border-t border-gray-100 pt-2">
                    <span className="font-bold text-gray-900">股利扣除利息</span>
                    <span className={`font-bold ${div.total - interest.total >= 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{signed(div.total - interest.total)}</span>
                  </div>
                  <p className="text-[11px] text-gray-400">
                    {year === thisYear ? '利息算到今天,' : ''}不含本金。股利大於利息,代表借錢投資的現金流打平還有剩。
                  </p>
                </div>
              ) : <p className="text-sm text-gray-400">今年沒有股利與借款紀錄</p>}
            </Section>

            <Section title="支出最多的類別" icon={<Receipt className="w-4 h-4 text-sky-500" />}>
              {cf.topExpenseCategories.length ? (
                <ul className="space-y-2">
                  {cf.topExpenseCategories.map(c => (
                    <li key={c.name} className="text-sm">
                      <div className="flex justify-between">
                        <span className="font-semibold text-gray-900">{c.name}</span>
                        <span className="tabular-nums text-gray-700">
                          {fmt(c.amount)}
                          <span className="ml-1.5 text-xs text-gray-400">{cf.expense ? `${((c.amount / cf.expense) * 100).toFixed(0)}%` : ''}</span>
                        </span>
                      </div>
                      <div className="h-1.5 mt-1 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-sky-400 rounded-full" style={{ width: `${cf.expense ? (c.amount / cf.expense) * 100 : 0}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-gray-400">沒有支出資料</p>}
            </Section>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StatCard
              icon={<Target className="w-4 h-4 text-indigo-500" />}
              label="財務目標"
              value={`${goalStats.done.length} / ${goalStats.total} 達成`}
              sub={goalStats.done.length ? goalStats.done.map(g => g.name).join('、') : goalStats.total ? '繼續加油!' : <Link href="/#section-goals" className="text-indigo-600 hover:underline">設定第一個目標</Link>}
            />
            <StatCard
              icon={<HeartPulse className="w-4 h-4 text-rose-500" />}
              label="財務健康分數"
              value={healthChange ? `${healthChange.from} → ${healthChange.to}` : '—'}
              tone={!healthChange ? 'neutral' : healthChange.to >= healthChange.from ? 'good' : 'bad'}
              sub={healthChange ? '年初 → 最新一次紀錄' : '累積兩筆以上快照後會顯示'}
            />
          </div>

          <TaxHelperCard year={year} {...taxData} />

          <p className="text-xs text-gray-400">
            收支以每月紀錄(沒有紀錄的月份以範本)估算;持股表現以年初收盤價或今年買入成本為基準,不含已賣出的持股。僅供個人回顧參考。
          </p>
        </>
      )}
    </div>
  );
}
