"use client";

import { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { User, Mail, Save, CheckCircle, Download, Upload, Database, Cloud, GraduationCap, RotateCcw, Palette } from 'lucide-react';
import { ThemeSegmented } from '../../../components/ThemeToggle';
import { useSettingsContext } from '../../../context/SettingsContext';
import { useToast } from '../../../context/ToastContext';
import { isBackupLike } from '../../../lib/backup';
import { useBackup } from '../../../hooks/useBackup';
import { useEmailEnabled } from '../../../hooks/useEmailEnabled';
import Link from 'next/link';
import { DeleteAccountCard } from '../../../components/DeleteAccountCard';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { resetGuideStorage } from '../../../lib/onboardingKeys';
import { useDemoStatus } from '../../../hooks/useDemoStatus';
import { ReportScheduleCard } from '../../../components/settings/ReportScheduleCard';
import { FxRatesCard } from '../../../components/settings/FxRatesCard';
import { DangerZoneCard } from '../../../components/settings/DangerZoneCard';
import { ReminderSettingsCard } from '../../../components/settings/ReminderSettingsCard';

export default function SettingsPage() {
  const { userName, setUserName, userEmail, setUserEmail, setOnboardingDone } = useSettingsContext();
  const { noOwnData } = useDemoStatus();
  const { exportBackup, importBackup, ready: backupReady } = useBackup();
  const { toast } = useToast();
  const { data: session, status: sessionStatus } = useSession();
  const isGoogleLinked = sessionStatus === 'authenticated' && !!session;
  const emailEnabled = useEmailEnabled();

  const [localName, setLocalName] = useState(userName);
  const [localEmail, setLocalEmail] = useState(userEmail);
  const [saved, setSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 待確認匯入的備份內容（以站內確認視窗取代瀏覽器原生 confirm）
  const [pendingBackup, setPendingBackup] = useState<Record<string, unknown> | null>(null);

  const handleResetGuides = () => {
    resetGuideStorage();
    setOnboardingDone(false);
    toast(
      noOwnData
        ? '已重新開啟新手引導，回到首頁即可看到歡迎視窗與入門清單'
        : '已重新開啟入門清單與各頁說明，回到首頁即可看到',
    );
  };

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [saved]);

  // 登入時姓名/Email 由 SettingsContext 提供 Google 帳號的值，這裡只需讓輸入框跟著走
  useEffect(() => {
    if (!isGoogleLinked) return;
    setLocalName(userName);
    setLocalEmail(userEmail);
  }, [isGoogleLinked, userName, userEmail]);

  const handleSave = () => {
    if (!isGoogleLinked) {
      setUserName(localName.trim());
    }
    setSaved(true);
    toast('個人資訊已儲存');
  };

  const hasChanges = !isGoogleLinked && localName.trim() !== userName;

  const handleExport = () => {
    void exportBackup().then(() => toast('備份已下載'));
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        if (!isBackupLike(data)) {
          toast('這個檔案不是備份檔，請選擇從本站下載的 JSON 檔', 'error');
          return;
        }
        setPendingBackup(data);
      } catch {
        toast('這個檔案不是備份檔，請選擇從本站下載的 JSON 檔', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmImport = async () => {
    const data = pendingBackup;
    setPendingBackup(null);
    if (!data) return;
    try {
      // 輸入框跟著匯入的值更新
      const { hasCloudFailure } = await importBackup(data, {
        setUserName: (v) => { setUserName(v); setLocalName(v); },
        setUserEmail: (v) => { setUserEmail(v); setLocalEmail(v); },
      });

      if (hasCloudFailure) {
        toast('備份已還原，但雲端同步的部分失敗，請稍後再試', 'error');
      } else {
        toast('已還原備份');
      }
    } catch {
      toast('還原備份失敗，請稍後再試', 'error');
    }
  };

  return (
    <>
      {pendingBackup && (
        <ConfirmDialog
          message="會用備份檔的內容覆蓋目前所有資料。為了安全，會先下載一份目前的資料，選錯檔案時可以用它還原。"
          confirmLabel="還原並覆蓋"
          onConfirm={() => { void confirmImport(); }}
          onCancel={() => setPendingBackup(null)}
        />
      )}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">設定</h1>
        <p className="text-sm text-gray-500 mt-1">
          {isGoogleLinked ? '姓名與信箱已與您的 Google 帳號同步' : '個人資料、匯率、備份、提醒與清除資料都在這裡設定'}
        </p>
      </div>

      {/* 桌機兩欄:左邊個人資料與資料管理,右邊提醒、引導與說明;危險區在最底部 */}
      <div className="max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
      <div className="space-y-8">

        {/* Profile Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          {/* Card Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-5">
            <div className="flex items-center gap-4">
              {isGoogleLinked && session.user?.image ? (
                <img
                  src={session.user.image}
                  alt="Google 頭像"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full border-2 border-white/30"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-white text-xl font-bold border-2 border-white/30">
                  {localName ? localName.charAt(0).toUpperCase() : <User className="w-6 h-6" aria-hidden />}
                </div>
              )}
              <div className="text-white">
                <h2 className="font-bold text-lg">{localName || '使用者'}</h2>
                <p className="text-sm text-white/70">{isGoogleLinked ? localEmail : '未登入，資料只存在這台裝置'}</p>
              </div>
              {isGoogleLinked && (
                <span className="ml-auto flex items-center gap-1 text-xs text-white/90 bg-white/15 px-2.5 py-1 rounded-full">
                  <Cloud className="w-3 h-3" />Google 帳號
                </span>
              )}
            </div>
          </div>

          {/* Form Body */}
          <div className="p-6 space-y-5">
            {/* Name Field */}
            <div>
              <label htmlFor="settings-name" className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <User className="w-4 h-4 text-gray-400" />
                使用者名稱
              </label>
              <input
                id="settings-name"
                type="text"
                value={localName}
                onChange={e => setLocalName(e.target.value)}
                placeholder="請輸入您的名稱"
                disabled={isGoogleLinked}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all bg-gray-50 focus:bg-white disabled:opacity-70 disabled:cursor-not-allowed"
              />
              <p className="text-xs text-gray-400 mt-1.5">
                {isGoogleLinked ? '來自 Google 帳號，登出後可自行編輯' : '此名稱將顯示在導覽列與報表中'}
              </p>
            </div>

            {/* 信件只會寄到登入的 Google 信箱,未登入時填了也用不到,所以不顯示 */}
            {isGoogleLinked && <div>
              <label htmlFor="settings-email" className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <Mail className="w-4 h-4 text-gray-400" />
                個人信箱
              </label>
              <input
                id="settings-email"
                type="email"
                value={localEmail}
                readOnly
                disabled
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all bg-gray-50 focus:bg-white disabled:opacity-70 disabled:cursor-not-allowed"
              />
              <p className="text-xs text-gray-400 mt-1.5">
                {emailEnabled ? '來自 Google 帳號，報表與提醒會寄到這裡' : '來自 Google 帳號'}
              </p>
            </div>}

            {/* Save Button */}
            <div className="flex items-center justify-between pt-2">
              <div>
                {saved && (
                  <span className="flex items-center gap-1.5 text-sm text-emerald-600 animate-fade-in">
                    <CheckCircle className="w-4 h-4" />
                    已儲存
                  </span>
                )}
              </div>
              <button
                onClick={handleSave}
                disabled={!hasChanges}
                className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-sm shadow-indigo-200"
              >
                <Save className="w-4 h-4" />
                儲存設定
              </button>
            </div>
          </div>
        </div>

        <FxRatesCard />

        {/* Backup Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-indigo-600" />
              <h3 className="text-base font-bold text-gray-900">資料備份與還原</h3>
            </div>
            <p className="text-sm text-gray-500 mt-1">把所有資料存成一個檔案，換瀏覽器或電腦時可以還原</p>
          </div>
          <div className="p-6 flex flex-col sm:flex-row gap-4">
            <button
              onClick={handleExport}
              disabled={!backupReady}
              title={backupReady ? undefined : '雲端資料載入中，請稍候'}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              下載備份
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!backupReady}
              title={backupReady ? undefined : '雲端資料載入中，請稍候'}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload className="w-4 h-4" />
              從備份還原
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
            />
          </div>
        </div>

      </div>
      <div className="space-y-8">

        <ReminderSettingsCard />

        {/* Appearance Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-indigo-600" />
              <h3 className="text-base font-bold text-gray-900">外觀</h3>
            </div>
            <p className="text-sm text-gray-500 mt-1">深色模式適合晚上查看。此設定只套用在這台裝置。</p>
          </div>
          <div className="p-6">
            <ThemeSegmented />
          </div>
        </div>

        {/* Onboarding Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-indigo-600" />
              <h3 className="text-base font-bold text-gray-900">新手引導</h3>
            </div>
            <p className="text-sm text-gray-500 mt-1">不小心關掉了首頁的入門清單或各頁說明？可以在這裡重新開啟。</p>
          </div>
          <div className="p-6">
            <button
              onClick={handleResetGuides}
              className="flex items-center justify-center gap-2 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              重新顯示新手引導
            </button>
          </div>
        </div>

        {emailEnabled && <ReportScheduleCard />}

        {/* Info Card */}
        <div className="bg-indigo-50 rounded-2xl p-5 border border-indigo-100">
          <h3 className="text-sm font-bold text-indigo-800 mb-2 flex items-center gap-1.5">
            {isGoogleLinked ? <><Cloud className="w-4 h-4" />雲端同步說明</> : <>🔒 隱私說明</>}
          </h3>
          {isGoogleLinked ? (
            <ul className="text-sm text-indigo-700 space-y-1.5">
              <li>• 您的財務資料（資產、負債、快照、股票、貸款、質押、現金流、目標、FIRE 設定等）會同步至雲端資料庫（美國），可跨裝置存取</li>
              <li>• 隱私遮蔽開關等介面偏好只存在這台裝置</li>
              <li>• 登出後可隨時使用同一 Google 帳號重新登入，取回雲端資料</li>
              {emailEnabled && <li>• 報表與提醒信由本站的郵件服務寄到您的 Google 帳號信箱，信件內容包含財務摘要</li>}
              <li>• 可隨時在下方刪除帳號，所有雲端資料會永久移除</li>
            </ul>
          ) : (
            <ul className="text-sm text-indigo-700 space-y-1.5">
              <li>• 您的財務資料僅儲存於這個瀏覽器（localStorage），不會上傳到我們的資料庫</li>
              <li>• 查詢股價時，伺服器只會收到股票代號，不會收到持股數量或金額</li>
              <li>• 清除瀏覽器資料將同時移除這些資料，請定期下載備份</li>
              <li>• 若要跨裝置使用或避免資料遺失，可使用右上角「登入 Google 帳號」啟用雲端同步</li>
            </ul>
          )}
          <p className="text-xs text-indigo-500 mt-3">
            詳見 <Link href="/privacy" className="underline">隱私權政策</Link> 與 <Link href="/terms" className="underline">服務條款</Link>
          </p>
        </div>

      </div>
      </div>

      <div className="max-w-6xl mt-8 space-y-8">
        {isGoogleLinked && <DeleteAccountCard />}
        <DangerZoneCard />
      </div>
    </>
  );
}
