"use client";

import type { ChangeExplanation, Driver, MonthChange } from '../../lib/netWorthAttribution';
import type { MoneyFormat } from '../../lib/moneyFormat';
import { MASK } from '../../lib/moneyFormat';

const MAX_DRIVERS = 4;

/** 漲紅跌綠 */
const tone = (n: number) => (n > 0 ? 'text-rose-600' : n < 0 ? 'text-emerald-600' : 'text-gray-500');

function signedWan(fmt: MoneyFormat, n: number): string {
  if (!fmt.show) return MASK;
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${fmt.wan(Math.abs(n))}`;
}

/** 超過 MAX_DRIVERS 項時,把影響小的併成「其他」 */
function topDrivers(drivers: Driver[]): { key: string; label: string; delta: number }[] {
  if (drivers.length <= MAX_DRIVERS) return drivers;
  const head = drivers.slice(0, MAX_DRIVERS - 1);
  const rest = drivers.slice(MAX_DRIVERS - 1).reduce((s, d) => s + d.delta, 0);
  return rest === 0 ? head : [...head, { key: 'rest', label: '其他', delta: rest }];
}

export function monthLabel(month: string, currentYear = new Date().getFullYear()): string {
  const [y, m] = month.split('-');
  return Number(y) === currentYear ? `${Number(m)} 月` : `${y} 年 ${Number(m)} 月`;
}

const shortDate = (d: string) => d.slice(5).replace('-', '/');

/** 淨值走勢圖下方:這段期間淨值為什麼變多/變少、變動最大的月份 */
export function NetWorthChangeExplain({ period, biggest, fmt }: {
  period: ChangeExplanation;
  biggest: MonthChange | null;
  fmt: MoneyFormat;
}) {
  const drivers = topDrivers(period.drivers);
  const mainOfBiggest = biggest?.drivers[0];
  const showsStockPrice = period.stockPriceEstimated
    && [period, biggest].some(e => e?.drivers.some(d => d.key === 'stockPrice'));

  return (
    <section aria-label="淨值變動原因" className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-sm">
      <p className="text-gray-700">
        這段期間（{shortDate(period.from.date)} → {shortDate(period.to.date)}）淨值
        <span className={`mx-1 font-bold tabular-nums ${tone(period.total)}`}>{signedWan(fmt, period.total)}</span>
        {period.total === 0 && '沒有變化'}
      </p>

      {drivers.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-gray-500">主要來自</span>
          {drivers.map(d => (
            <span
              key={d.key}
              className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs ring-1 ring-gray-200"
            >
              <span className="text-gray-600">{d.label}</span>
              <span className={`font-semibold tabular-nums ${tone(d.delta)}`}>{signedWan(fmt, d.delta)}</span>
            </span>
          ))}
        </div>
      )}

      {biggest && (
        <p className="mt-2 text-xs text-gray-600">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-500 align-middle" aria-hidden />
          變動最大的月份：<b>{monthLabel(biggest.month)}</b>
          <span className={`ml-1 font-semibold tabular-nums ${tone(biggest.total)}`}>{signedWan(fmt, biggest.total)}</span>
          {mainOfBiggest && (
            <>
              ，主要因為{mainOfBiggest.label}
              <span className={`ml-1 font-semibold tabular-nums ${tone(mainOfBiggest.delta)}`}>{signedWan(fmt, mainOfBiggest.delta)}</span>
            </>
          )}
        </p>
      )}

      {showsStockPrice && (
        <p className="mt-2 text-[11px] text-gray-400">
          股價漲跌是依每天記錄的持股市值估算；同一檔股票加碼或減碼，也會算在股價漲跌裡。
        </p>
      )}
    </section>
  );
}
