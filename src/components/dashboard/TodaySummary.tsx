"use client";

import { useMemo } from 'react';
import Link from 'next/link';
import { TrendingUp, TrendingDown, LineChart, CalendarClock, Coins, Sparkles, CalendarRange, ChevronRight } from 'lucide-react';
import { useAssetContext } from '../../context/AssetContext';
import { usePortfolioSummary } from '../../context/AppContext';
import { useStockContext } from '../../context/StockContext';
import { useLoanContext } from '../../context/LoanContext';
import { useSettingsContext } from '../../context/SettingsContext';
import { useBillsContext } from '../../context/BillsContext';
import { formatMoney, MASK } from '../../lib/moneyFormat';
import { localDateStr } from '../../lib/dateUtils';
import { daysBetween, netWorthChange, nextPayment, stockDayChange, type UpcomingPayment } from '../../lib/todaySummary';

type UpcomingPaymentKind = UpcomingPayment['kind'];
import { projectPortfolioDividends, dividendAmountTWD } from '../../lib/upcomingDividends';
import { isUSDPosition } from '../../lib/stockCalc';
import { useUpcomingDividends } from '../../hooks/useUpcomingDividends';

function signed(n: number, show: boolean) {
  if (!show) return '****';
  const s = formatMoney(Math.abs(n));
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${s}`;
}

const DIVIDEND_WINDOW_DAYS = 45;

function addDays(d: string, n: number) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

function whenLabel(days: number) {
  if (days <= 0) return '今天';
  if (days === 1) return '明天';
  return `${days} 天後`;
}

function shortDate(d: string) {
  const [, m, day] = d.split('-');
  return `${Number(m)}/${Number(day)}`;
}

function Tile({ href, icon, label, children, tone = 'neutral' }: {
  href: string; icon: React.ReactNode; label: string; children: React.ReactNode;
  tone?: 'up' | 'down' | 'warn' | 'neutral';
}) {
  // 台股慣例:漲紅跌綠
  const ring = {
    up: 'hover:border-rose-300',
    down: 'hover:border-emerald-300',
    warn: 'hover:border-amber-300',
    neutral: 'hover:border-indigo-300',
  }[tone];
  return (
    <Link
      href={href}
      className={`group flex items-start gap-3 bg-white border border-gray-100 rounded-2xl px-4 py-3 shadow-sm transition-colors ${ring}`}
    >
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-gray-500">{label}</p>
        {children}
      </div>
    </Link>
  );
}

const PAY_KIND_LABEL: Record<UpcomingPaymentKind, string> = {
  loan: '月繳 ', pledge: '質押到期 ', card: '信用卡 ', premium: '保費 ',
};

/** 首頁頂部「今天有沒有事」:淨資產變化、持股今日損益、下一筆扣款、即將配息 */
export function TodaySummary({ showReview = true }: { /** 沒有任何資料時不顯示年度回顧入口 */ showReview?: boolean }) {
  const { showValues, usdToTwd } = useSettingsContext();
  const { snapshots } = useAssetContext();
  const { netWorth, assetsLoading } = usePortfolioSummary();
  const { stockItems, stockQuotes, dividendRecords } = useStockContext();
  const { loans, pledgeItems } = useLoanContext();
  const { creditCards, insurancePolicies } = useBillsContext();
  const today = localDateStr();

  const nw = useMemo(() => netWorthChange(snapshots, netWorth, today), [snapshots, netWorth, today]);
  const day = useMemo(() => stockDayChange(stockItems, stockQuotes, usdToTwd), [stockItems, stockQuotes, usdToTwd]);
  const pay = useMemo(
    () => nextPayment(loans, pledgeItems, today, { cards: creditCards, policies: insurancePolicies }),
    [loans, pledgeItems, today, creditCards, insurancePolicies],
  );
  // 與績效分頁、股利日曆同一套推估(已公告 + 市場除息資料),只列 45 天內
  const upcoming = useUpcomingDividends(stockItems.map(s => s.symbol));
  const divs = useMemo(() => {
    const until = addDays(today, DIVIDEND_WINDOW_DAYS);
    return projectPortfolioDividends(
      stockItems, s => (isUSDPosition(s, stockQuotes[s]) ? 'USD' : 'TWD'), dividendRecords, upcoming, today, 2,
    ).filter(d => d.exDate <= until);
  }, [stockItems, stockQuotes, dividendRecords, upcoming, today]);

  if (assetsLoading) return null;

  const payDays = pay ? daysBetween(today, pay.date) : null;
  // 12 月看今年、1 月看去年的年度回顧
  const month = Number(today.slice(5, 7));
  const reviewYear = month === 12 ? Number(today.slice(0, 4)) : month === 1 ? Number(today.slice(0, 4)) - 1 : null;
  const divTotal = divs.reduce((s, d) => s + (dividendAmountTWD(d, usdToTwd) ?? 0), 0);

  return (
    <section aria-label="今日變化" className="mb-6">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="w-4 h-4 text-indigo-500" />
        <h2 className="text-sm font-bold text-gray-700">今日變化</h2>
        <span className="text-xs text-gray-400">{shortDate(today)}</span>
      </div>
      {reviewYear && showReview && (
        <Link
          href="/review"
          className="keep-white mb-3 flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-sm hover:brightness-110 transition"
          style={{ background: 'linear-gradient(90deg, #4f46e5, #7c3aed)' }}
        >
          <CalendarRange className="w-5 h-5 shrink-0" />
          <span className="text-sm font-semibold flex-1">{reviewYear} 年度回顧出爐了：淨資產成長、最賺的持股、全年股利一次看</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </Link>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile
          href="#section-networth"
          tone={!nw ? 'neutral' : nw.delta >= 0 ? 'up' : 'down'}
          label={nw ? `淨資產（比 ${shortDate(nw.baseDate)}）` : '淨資產變化'}
          icon={nw && nw.delta < 0
            ? <TrendingDown className="w-5 h-5 text-emerald-500" />
            : <TrendingUp className="w-5 h-5 text-rose-500" />}
        >
          {nw ? (
            // 台股慣例:漲紅跌綠
            <p className={`text-lg font-bold tabular-nums ${nw.delta > 0 ? 'text-rose-600' : nw.delta < 0 ? 'text-emerald-600' : 'text-gray-900'}`}>
              {signed(nw.delta, showValues)}
            </p>
          ) : (
            <p className="text-xs text-gray-400 mt-1">明天起會顯示與前一天的差距</p>
          )}
        </Tile>

        <Tile
          href="/stocks"
          tone={!day ? 'neutral' : day.amount >= 0 ? 'up' : 'down'}
          label="持股今日損益"
          icon={<LineChart className="w-5 h-5 text-indigo-500" />}
        >
          {day ? (
            // 與股票頁一致採台股慣例:漲紅跌綠
            <p className={`text-lg font-bold tabular-nums ${day.amount > 0 ? 'text-rose-600' : day.amount < 0 ? 'text-emerald-600' : 'text-gray-900'}`}>
              {signed(day.amount, showValues)}
              <span className="ml-1.5 text-xs font-semibold">{day.pct >= 0 ? '+' : ''}{day.pct.toFixed(2)}%</span>
            </p>
          ) : (
            <p className="text-xs text-gray-400 mt-1">{stockItems.length ? '報價載入中…' : '尚未加入持股'}</p>
          )}
        </Tile>

        <Tile
          href={pay?.kind === 'premium' ? '/insurance' : '/debt'}
          tone={payDays !== null && payDays <= 3 ? 'warn' : 'neutral'}
          label="下一筆扣款"
          icon={<CalendarClock className={`w-5 h-5 ${payDays !== null && payDays <= 3 ? 'text-amber-500' : 'text-sky-500'}`} />}
        >
          {pay && payDays !== null ? (
            <>
              <p className="text-sm font-bold text-gray-900 truncate">
                {pay.name}
                <span className={`ml-1.5 text-xs font-semibold ${payDays <= 3 ? 'text-amber-600' : 'text-gray-500'}`}>
                  {whenLabel(payDays)}（{shortDate(pay.date)}）
                </span>
              </p>
              <p className="text-xs text-gray-500 tabular-nums">
                {PAY_KIND_LABEL[pay.kind]}{showValues ? formatMoney(pay.amount) : MASK}
              </p>
            </>
          ) : (
            <p className="text-xs text-gray-400 mt-1">近期沒有應繳款項</p>
          )}
        </Tile>

        <Tile
          href="/stocks#dividends"
          tone="neutral"
          label={`即將配息（${DIVIDEND_WINDOW_DAYS} 天內）`}
          icon={<Coins className="w-5 h-5 text-amber-500" />}
        >
          {divs.length > 0 ? (
            <>
              <p className="text-sm font-bold text-gray-900 truncate">
                {divs.slice(0, 2).map(d => `${d.symbol.replace(/\.TWO?$/, '')} ${shortDate(d.exDate)}`).join('、')}
                {divs.length > 2 && <span className="text-xs text-gray-500"> 等 {divs.length} 檔</span>}
              </p>
              <p className="text-xs text-gray-500 tabular-nums">約 {showValues ? formatMoney(divTotal) : MASK}</p>
            </>
          ) : (
            <p className="text-xs text-gray-400 mt-1">{stockItems.length ? '近期沒有配息' : '加入持股後會自動預估'}</p>
          )}
        </Tile>
      </div>
    </section>
  );
}
