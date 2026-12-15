"use client";

export function StatCard({ icon, label, value, sub, tone = 'neutral' }: {
  icon: React.ReactNode; label: string; value: string; sub?: React.ReactNode;
  tone?: 'good' | 'bad' | 'neutral';
}) {
  // 台股慣例:好的(正數)用紅、不好的用綠
  const color = tone === 'good' ? 'text-rose-600' : tone === 'bad' ? 'text-emerald-600' : 'text-gray-900';
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm break-inside-avoid">
      <div className="flex items-center gap-2 text-xs font-semibold text-gray-500">{icon}{label}</div>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${color}`}>{value}</p>
      {sub && <div className="mt-1 text-xs text-gray-500">{sub}</div>}
    </div>
  );
}

export function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm break-inside-avoid">
      <h2 className="flex items-center gap-2 font-bold text-gray-900 mb-3">{icon}{title}</h2>
      {children}
    </section>
  );
}
