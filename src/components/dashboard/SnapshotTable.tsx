"use client";
import { Camera, Trash2, ChevronDown, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SnapshotDetailDialog } from './SnapshotDetailDialog';
import { ConfirmDialog } from '../ConfirmDialog';
import type { AssetSnapshot } from '../../types';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';

export function SnapshotTable({
  snapshots,
  showValues,
  takeSnapshot,
  onDelete,
  loading = false,
}: {
  snapshots: AssetSnapshot[];
  showValues: boolean;
  takeSnapshot: () => void;
  onDelete: (id: string) => void;
  loading?: boolean;
}) {
  const mf = useMoneyFormat();
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // 新到舊排列,並算出與前一筆(較舊)的淨資產差
  const rows = useMemo(() => {
    const asc = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
    return asc.map((s, i) => ({ snap: s, delta: i > 0 ? s.netWorth - asc[i - 1].netWorth : null })).reverse();
  }, [snapshots]);

  return (
    <div className="mt-6">
      <details className="group">
        <summary className="flex items-center gap-2 cursor-pointer text-sm font-medium text-gray-500 hover:text-gray-700 select-none list-none">
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
          每日資產紀錄（{loading ? '載入中…' : `${snapshots.length} 筆`}）
          {!loading && snapshots.length > 0 && <span className="hidden sm:inline text-xs font-normal text-gray-400">點任一天看細項</span>}
          <button
            onClick={e => { e.preventDefault(); takeSnapshot(); }}
            disabled={loading}
            className="ml-auto shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-sm bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Camera className="w-4 h-4" />
            記錄今天
          </button>
        </summary>
        <div className="mt-3 rounded-xl border border-gray-100 overflow-hidden">
          {loading ? (
            <p className="p-4 text-sm text-gray-400 text-center">雲端資料載入中…</p>
          ) : snapshots.length === 0 ? (
            <p className="p-4 text-sm text-gray-400 text-center">尚無紀錄，點擊「記錄今天」開始累積（系統每天也會自動記錄一筆）</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-gray-500 font-medium">日期</th>
                  <th className="px-4 py-2 text-right text-gray-500 font-medium">總資產</th>
                  <th className="px-4 py-2 text-right text-gray-500 font-medium">總負債</th>
                  <th className="px-4 py-2 text-right text-gray-500 font-medium">淨資產</th>
                  <th className="px-4 py-2 text-right text-gray-500 font-medium hidden sm:table-cell">較前一筆</th>
                  <th className="px-4 py-2 text-right text-gray-500 font-medium hidden md:table-cell">加權指數</th>
                  <th className="px-4 py-2 text-right" />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ snap, delta }) => (
                  <tr
                    key={snap.id}
                    onClick={() => setOpenId(snap.id)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenId(snap.id); } }}
                    tabIndex={0}
                    title="點擊查看當天細項明細"
                    className="group/row border-t border-gray-50 hover:bg-indigo-50/60 cursor-pointer focus:outline-none focus-visible:bg-indigo-50"
                  >
                    <td className="px-4 py-2 text-gray-700 whitespace-nowrap">
                      {snap.date}
                      {(snap.detail || snap.hasDetail) && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-indigo-400 align-middle" title="含細項" />}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-gray-800">
                      {mf.money(snap.totalAssets)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-rose-600">
                      {mf.money(snap.totalLiabilities)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-indigo-600">
                      {mf.money(snap.netWorth)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono hidden sm:table-cell ${
                      delta === null || delta === 0 ? 'text-gray-400' : delta > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}>
                      {delta === null ? '—' : delta === 0 ? '±0' : `${delta > 0 ? '▲' : '▼'}${mf.show ? ` ${mf.num(Math.abs(delta))}` : ''}`}
                    </td>
                    <td className="px-4 py-2 text-right font-mono hidden md:table-cell whitespace-nowrap">
                      <TwiiCell snap={snap} />
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        onClick={e => { e.stopPropagation(); setToDelete(snap.id); }}
                        className="p-1 text-red-400 hover:text-red-600 transition-colors align-middle"
                        aria-label={`刪除 ${snap.date} 的紀錄`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ChevronRight className="inline w-4 h-4 ml-1 text-gray-300 group-hover/row:text-indigo-500 align-middle" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </details>

      {openId && (
        <SnapshotDetailDialog
          snapshots={snapshots}
          snapshotId={openId}
          showValues={showValues}
          onNavigate={setOpenId}
          onClose={() => setOpenId(null)}
        />
      )}

      {toDelete && (
        <ConfirmDialog
          message={`確定刪除 ${snapshots.find(s => s.id === toDelete)?.date} 的紀錄？刪除後走勢圖會少這一天。`}
          confirmLabel="刪除這筆紀錄"
          onConfirm={() => { onDelete(toDelete); setToDelete(null); }}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}

/** 當天台股加權指數收盤與漲跌點數(舊紀錄沒有大盤資料時顯示 —) */
function TwiiCell({ snap }: { snap: AssetSnapshot }) {
  const m = snap.market?.find(x => x.s === '^TWII');
  if (!m) return <span className="text-gray-300">—</span>;
  const tone = m.d > 0 ? 'text-rose-600' : m.d < 0 ? 'text-emerald-600' : 'text-gray-400';
  return (
    <>
      <span className="text-gray-700">{Math.round(m.c).toLocaleString()}</span>
      <span className={`ml-1.5 text-xs ${tone}`}>{m.d > 0 ? '▲' : m.d < 0 ? '▼' : ''}{Math.abs(m.d).toFixed(0)}</span>
    </>
  );
}
