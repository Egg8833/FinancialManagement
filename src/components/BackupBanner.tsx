"use client";

import { useSession } from 'next-auth/react';
import { ShieldAlert, Download, X } from 'lucide-react';
import { useSettingsContext } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useBackup } from '../hooks/useBackup';
import { useStickyState } from '../hooks/useStickyState';
import { useAssetContext } from '../context/AssetContext';
import { isDemoAssets } from '../lib/demoData';

function daysSince(isoDate: string): number {
  if (!isoDate) return Infinity;
  return Math.floor((Date.now() - new Date(isoDate).getTime()) / 86_400_000);
}

/** 備份提醒多久沒備份才出現;按 X 後同樣隔這麼久才再出現 */
const REMIND_DAYS = 7;

/**
 * 訪客(資料只在這個瀏覽器)超過 7 天沒備份時提醒。
 * 登入雲端的人資料已同步,不顯示;還在看範例資料、沒有自己資料時也不顯示。
 */
export function BackupBanner() {
  const { lastExportDate } = useSettingsContext();
  const { assets, liabilities } = useAssetContext();
  const { exportBackup } = useBackup();
  const { toast } = useToast();
  const { status: sessionStatus } = useSession();
  const [dismissedAt, setDismissedAt] = useStickyState<string>('', 'compass-backup-banner-dismissed');

  if (sessionStatus !== 'unauthenticated') return null;
  const hasOwnData = !isDemoAssets(assets) && (assets.some(c => c.items.length > 0) || liabilities.length > 0);
  if (!hasOwnData) return null;

  const days = daysSince(lastExportDate);
  const neverExported = !lastExportDate;
  if (days < REMIND_DAYS || daysSince(dismissedAt) < REMIND_DAYS) return null;

  const handleExportNow = () => {
    void exportBackup().then(() => toast('資料已匯出備份'));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-3">
      <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
        <p className="flex-1 text-sm text-amber-800 font-medium">
          {neverExported ? '您尚未備份過資料' : `距上次備份已 ${days} 天`}，資料只存在這個瀏覽器，建議備份或登入 Google 帳號同步。
        </p>
        <button
          onClick={handleExportNow}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          立即備份
        </button>
        <button
          onClick={() => setDismissedAt(new Date().toISOString())}
          className="p-1 text-amber-400 hover:text-amber-600 transition-colors shrink-0"
          title={`${REMIND_DAYS} 天內不再提醒`}
          aria-label="暫時忽略備份提醒"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
