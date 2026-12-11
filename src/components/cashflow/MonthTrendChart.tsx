"use client";
import { TrendingUp } from 'lucide-react';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine,
} from 'recharts';

interface TrendDataPoint {
  label: string;
  income: number;
  expense: number;
  net: number;
}

interface Props {
  data: TrendDataPoint[];
  showValues: boolean;
}

export function MonthTrendChart({ data, showValues }: Props) {
  const fmt = useMoneyFormat();
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm mb-8">
      <div className="flex items-center gap-2 mb-1">
        <TrendingUp className="w-4 h-4 text-indigo-500" />
        <h3 className="text-base font-bold text-gray-900">近 12 個月收支趨勢</h3>
      </div>
      <p className="text-xs text-gray-400 mb-5">每月固定收支 + 年度一次性項目（獎金、股利、臨時支出）</p>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 5, right: 5, left: 0, bottom: 0 }} barCategoryGap="20%" barGap={1}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-gray-100, #f1f5f9)" />
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
          <YAxis
            axisLine={false} tickLine={false}
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            tickFormatter={v => showValues ? `${+(v / 10000).toFixed(1)}萬` : ''}
            width={38}
          />
          <Tooltip
            formatter={(v, name) => [fmt.money(Number(v)), String(name)]}
            contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
          />
          <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
          <ReferenceLine y={0} stroke="var(--color-gray-200, #e2e8f0)" />
          {/* 與本頁其他地方一致:收入紅、支出綠 */}
          <Bar dataKey="income"  name="收入"   fill="#f43f5e" radius={[3, 3, 0, 0]} />
          <Bar dataKey="expense" name="支出"   fill="#10b981" radius={[3, 3, 0, 0]} />
          <Bar dataKey="net"     name="結餘"   fill="#3b82f6" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
