"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

export function ReviewNetWorthChart({ data, showValues }: {
  data: { month: number; netWorth: number }[];
  showValues: boolean;
}) {
  const mf = useMoneyFormat();
  const fmt = (v: number) => `${Math.round(v / 10_000).toLocaleString()}萬`;
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data.map(d => ({ ...d, label: `${d.month}月` }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="reviewNw" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-gray-100, #f1f5f9)" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis
            tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={56}
            tickFormatter={v => (showValues ? fmt(v as number) : '')}
            domain={['auto', 'auto']}
          />
          <Tooltip
            formatter={(v: unknown) => [mf.money(v as number), '淨資產']}
            contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
          />
          <Area type="monotone" dataKey="netWorth" stroke="#6366f1" strokeWidth={2.5} fill="url(#reviewNw)" dot={{ r: 3 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
