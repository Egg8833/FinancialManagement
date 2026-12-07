import Link from 'next/link';
import type { DashboardAlert } from '../../lib/dashboardAlerts';

/** 首頁頂部警示列(規則見 lib/dashboardAlerts) */
export function DashboardAlerts({ alerts }: { alerts: DashboardAlert[] }) {
  if (alerts.length === 0) return null;
  return (
    <div className="mb-6 space-y-2">
      {alerts.map((alert, i) => (
        <div
          key={i}
          className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
            alert.level === 'warn'
              ? 'bg-amber-50 border border-amber-200 text-amber-800'
              : 'bg-indigo-50 border border-indigo-200 text-indigo-800'
          }`}
        >
          <span className="shrink-0">{alert.level === 'warn' ? '⚠️' : '💡'}</span>
          <span className="flex-1">{alert.message}</span>
          <Link
            href={alert.href}
            className="ml-2 shrink-0 text-xs font-semibold underline underline-offset-2 opacity-80 hover:opacity-100 transition-opacity"
          >
            {alert.cta}
          </Link>
        </div>
      ))}
    </div>
  );
}
