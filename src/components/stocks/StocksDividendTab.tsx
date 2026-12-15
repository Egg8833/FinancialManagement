'use client';

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import { RefreshCw, Info } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import { localDateStr } from '../../lib/dateUtils';
import { nhiSummary, NHI_RATE, NHI_THRESHOLD } from '../../lib/performanceCalc';
import { useDividendSync } from '../../hooks/useDividendSync';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { useNextDividends } from '../../hooks/useNextDividends';
import { ErrorBoundary } from '../ErrorBoundary';
import { ChartSkeleton } from '../ui/Skeleton';
import { UpcomingDividendsCard } from './performance/UpcomingDividendsCard';
import { DividendTaxCard } from './performance/DividendTaxCard';

const DividendCalendar = dynamic(
  () => import('../DividendCalendar').then(m => ({ default: m.DividendCalendar })),
  { loading: () => <ChartSkeleton />, ssr: false },
);
const DividendSchedule = dynamic(
  () => import('../DividendSchedule').then(m => ({ default: m.DividendSchedule })),
  { loading: () => <ChartSkeleton />, ssr: false },
);

/** 股票頁「股利」分頁:接下來的配息、稅務(健保補充保費、所得稅)、股利日曆與除息紀錄 */
export function StocksDividendTab() {
  const { usdToTwd } = useSettingsContext();
  const { stockQuotes, dividendRecords } = useStockContext();
  const f = useMoneyFormat();
  const { sync, isSyncing } = useDividendSync();
  const { upcomingList } = useNextDividends();

  const today = localDateStr();
  const currentYear = Number(today.slice(0, 4));
  const nhi = useMemo(() => nhiSummary(dividendRecords, currentYear), [dividendRecords, currentYear]);
  const symbolNames = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [s, q] of Object.entries(stockQuotes)) if (q?.shortName) out[s] = q.shortName;
    return out;
  }, [stockQuotes]);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={() => sync()}
          disabled={isSyncing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-indigo-600 border border-indigo-200 rounded-lg hover:bg-indigo-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? '同步中…' : '重新同步股利'}
        </button>
      </div>

      <UpcomingDividendsCard list={upcomingList} names={symbolNames} usdToTwd={usdToTwd} />

      {nhi.count > 0 && (
        <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">
          <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-blue-800">二代健保補充保費提醒（{currentYear} 年）</p>
            <p className="text-xs text-blue-700 mt-0.5">
              本年度共 {nhi.count} 筆台股股利單次達 NT${NHI_THRESHOLD.toLocaleString('en-US')}，
              預估須繳補充保費 <span className="font-bold">NT${f.num(nhi.premium)}</span>（費率 {(NHI_RATE * 100).toFixed(2)}%）。
              年度總股利：NT${f.num(nhi.totalTWD)}
            </p>
          </div>
        </div>
      )}

      <DividendTaxCard records={dividendRecords} currentYear={currentYear} month={Number(today.slice(5, 7))} />

      <ErrorBoundary><DividendCalendar /></ErrorBoundary>
      <ErrorBoundary><DividendSchedule /></ErrorBoundary>
    </div>
  );
}
