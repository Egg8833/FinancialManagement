"use client";

import { useSession } from 'next-auth/react';
import { ShieldAlert, Download, X } from 'lucide-react';
import { useSettingsContext } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useBackup } from '../hooks/useBackup';
import { useStickyState } from '../hooks/useStickyState';
import { useAssetContext } from '../context/AssetContext';
import { hasOwnAssetData } from '../lib/demoCleanup';
import { useDemoStatus } from '../hooks/useDemoStatus';

function daysSince(isoDate: string): number {
  if (!isoDate) return Infinity;
  return Math.floor((Date.now() - new Date(isoDate).getTime()) / 86_400_000);
}

/** 備份提醒多久沒備份才出現;按 X 後同樣隔這麼久才再出現 */
const REMIND_DAYS = 7;
/** 從沒備份過時,自己的資料至少這麼多筆才提醒(只新增一兩筆就跳大橫幅太早) */
const MIN_OWN_ITEMS = 5;
/** 設定頁「提醒」可關閉備份提醒(只存在這台裝置) */
export const BACKUP_REMINDER_OFF_KEY = 'compass-backup-reminder-off';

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
  const [reminderOff] = useStickyState<boolean>(false, BACKUP_REMINDER_OFF_KEY);
  const { own } = useDemoStatus();

  if (sessionStatus !== 'unauthenticated' || reminderOff) return null;
  // 從範例開始、混著範例項目也算有自己的資料
  const hasOwnData = hasOwnAssetData(assets, liabilities);
  if (!hasOwnData) return null;

  const days = daysSince(lastExportDate);
  const neverExported = !lastExportDate;
  if (days < REMIND_DAYS || daysSince(dismissedAt) < REMIND_DAYS) return null;
  if (neverExported && own < MIN_OWN_ITEMS) return null;

  const handleExportNow = () => {
    void exportBackup().then(() => toast('備份已下載'));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-3">
      <div className="flex items-center gap-2 sm:gap-3 bg-amber-50 border border-amber-200 rounded-xl px-3 sm:px-4 py-2">
        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
        <p className="flex-1 text-xs sm:text-sm text-amber-800">
          {neverExported ? '還沒備份過' : `距上次備份 ${days} 天`}
          <span className="hidden sm:inline">，資料只存在這個瀏覽器，建議下載備份或登入同步</span>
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
