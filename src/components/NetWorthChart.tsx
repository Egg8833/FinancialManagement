"use client";

import { useState, useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceDot,
} from 'recharts';
import { explainPeriod, biggestMonthChange } from '../lib/netWorthAttribution';
import { NetWorthChangeExplain } from './dashboard/NetWorthChangeExplain';
import { SnapshotDetailDialog } from './dashboard/SnapshotDetailDialog';
import type { AssetSnapshot } from '../types';
import { ChartSkeleton } from './ui/Skeleton';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

type Range = '1M' | '3M' | '6M' | '1Y';

const RANGE_DAYS: Record<Range, number> = { '1M': 30, '3M': 90, '6M': 180, '1Y': 365 };

interface NetWorthChartProps {
  snapshots: AssetSnapshot[];
  showValues: boolean;
  loading?: boolean;
  /** 歷史快照不足時改用的「範例趨勢」（僅預覽，不會寫入） */
  previewSnapshots?: AssetSnapshot[];
}

export function NetWorthChart({ snapshots: realSnapshots, showValues, loading = false, previewSnapshots }: NetWorthChartProps) {
  const fmt = useMoneyFormat();
  const isPreview = realSnapshots.length < 2 && (previewSnapshots?.length ?? 0) >= 2;
  const snapshots = isPreview ? previewSnapshots! : realSnapshots;
  const [range, setRange] = useState<Range>(isPreview ? '6M' : '3M');
  const [openId, setOpenId] = useState<string | null>(null);

  const data = useMemo(() => {
    const cutoff = new Date(Date.now() - RANGE_DAYS[range] * 86400_000);
    return snapshots
      .filter(s => new Date(s.date) >= cutoff)
      .map(s => ({ ...s, label: s.date.slice(5) }));
  }, [snapshots, range]);

  // 範例趨勢是模擬的,不做原因拆解
  const period = useMemo(() => (isPreview ? null : explainPeriod(data)), [isPreview, data]);
  const biggest = useMemo(() => (isPreview ? null : biggestMonthChange(data)), [isPreview, data]);

  const ranges: Range[] = ['1M', '3M', '6M', '1Y'];

  // 雲端資料載入中：先顯示 skeleton，避免誤判成「資料累積中」的空狀態
  if (loading) {
    return <ChartSkeleton height="h-56" />;
  }

  if (snapshots.length < 2) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-8">
        <h3 className="text-base font-bold text-gray-900 mb-1">淨值歷史趨勢</h3>
        <p className="text-sm text-gray-400 mt-1">
          資料累積中：系統每天開啟時會自動記錄一筆快照，也可以按右上角「記錄今天」手動記錄。至少需要 2 筆才能顯示趨勢圖。
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-8">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 className="text-base font-bold text-gray-900 flex items-center gap-2 whitespace-nowrap">
          淨值歷史趨勢
          {isPreview && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">範例趨勢</span>
          )}
        </h3>
        <div className="flex gap-1">
          {ranges.map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                range === r ? 'bg-indigo-600 text-white' : 'text-gray-500 hover:bg-gray-100'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {showValues ? (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart
            data={data}
            margin={{ top: 4, right: 8, bottom: 4, left: 8 }}
            // 點圖上任一天:打開那天的細項(和下方「每日紀錄」同一個視窗);範例趨勢不能點
            onClick={isPreview ? undefined : (state) => {
              const idx = state?.activeTooltipIndex;
              const snap = idx == null ? undefined : data[Number(idx)];
              if (snap) setOpenId(snap.id);
            }}
            style={isPreview ? undefined : { cursor: 'pointer' }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#9ca3af' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#9ca3af' }}
              tickLine={false}
              axisLine={false}
              tickFormatter={v => `${Math.round(v / 10000)}萬`}
              width={48}
            />
            <Tooltip
              formatter={(value) => [fmt.money(Number(value)), '淨值']}
              labelStyle={{ color: '#6b7280', fontSize: 12 }}
              contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 12 }}
            />
            <Line
              type="monotone"
              dataKey="netWorth"
              stroke="#4f46e5"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: '#4f46e5' }}
              isAnimationActive={false}
            />
            {biggest && (
              <ReferenceDot
                x={biggest.to.date.slice(5)}
                y={biggest.to.netWorth}
                r={5}
                fill="#f59e0b"
                stroke="#fff"
                strokeWidth={2}
                ifOverflow="extendDomain"
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <div className="h-[200px] flex items-center justify-center text-gray-400 text-sm bg-gray-50 rounded-xl">
          數值已隱藏
        </div>
      )}
      {!isPreview && showValues && (
        <p className="mt-1 text-right text-[11px] text-gray-400">點圖上任一天，可看當天的資產細項</p>
      )}
      {period && <NetWorthChangeExplain period={period} biggest={biggest} fmt={fmt} />}
      {openId && (
        <SnapshotDetailDialog
          snapshots={realSnapshots}
          snapshotId={openId}
          showValues={showValues}
          onNavigate={setOpenId}
          onClose={() => setOpenId(null)}
        />
      )}
      {isPreview && (
        <p className="text-xs text-gray-400 mt-3">
          這是依目前數字模擬的示意曲線。系統每天會自動幫你記錄一筆快照（也可按右上角「記錄今天」），累積 2 筆以上就會換成你的真實趨勢。
        </p>
      )}
    </div>
  );
}
