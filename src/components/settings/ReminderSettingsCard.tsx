"use client";

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Bell } from 'lucide-react';
import { useStickyState } from '../../hooks/useStickyState';
import { BACKUP_REMINDER_OFF_KEY } from '../BackupBanner';
import { useEmailEnabled } from '../../hooks/useEmailEnabled';

/** 設定頁的「提醒」:備份提醒開關(只存在這台裝置);Email 提醒另見下方報表卡片 */
export function ReminderSettingsCard() {
  const [off, setOff] = useStickyState<boolean>(false, BACKUP_REMINDER_OFF_KEY);
  const { status } = useSession();
  const signedIn = status === 'authenticated';
  const emailEnabled = useEmailEnabled();

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-indigo-600" />
          <h3 className="text-base font-bold text-gray-900">提醒</h3>
        </div>
        <p className="text-sm text-gray-500 mt-1">此設定只套用在這台裝置。</p>
      </div>
      <div className="p-6 space-y-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={!off}
            onChange={e => setOff(!e.target.checked)}
            className="mt-1 w-4 h-4 accent-indigo-600"
          />
          <span>
            <span className="block text-sm font-medium text-gray-800">備份提醒</span>
            <span className="block text-xs text-gray-500 mt-0.5">
              {signedIn
                ? '已登入，資料會同步到雲端，不會出現備份提醒。'
                : '超過 7 天沒下載備份時，在頁面上方提醒一次（資料只存在這個瀏覽器，清除瀏覽器資料就會消失）。'}
            </span>
          </span>
        </label>
        <p className="text-xs text-gray-500">
          下一筆貸款扣款會顯示在<Link href="/" className="text-indigo-600 hover:underline mx-0.5">總覽</Link>的「今日變化」。
          {emailEnabled && '登入後可在下方設定 Email 報表與提醒。'}
        </p>
      </div>
    </div>
  );
}
