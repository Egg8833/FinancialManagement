"use client";

import { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { User, Mail, Save, CheckCircle, DollarSign, Download, Upload, Database, Bell, Cloud, GraduationCap, RotateCcw, Palette } from 'lucide-react';
import { ThemeSegmented } from '../../components/ThemeToggle';
import { useAssetContext } from '../../context/AssetContext';
import { useCashFlowContext } from '../../context/CashFlowContext';
import { useLoanContext } from '../../context/LoanContext';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import { useToast } from '../../context/ToastContext';
import { buildBackup, applyBackup } from '../../lib/backup';
import { localDateStr } from '../../lib/dateUtils';
import Link from 'next/link';
import { DeleteAccountCard } from '../../components/DeleteAccountCard';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { resetGuideStorage } from '../../lib/onboardingKeys';
import { isDemoAssets } from '../../lib/demoData';

export default function SettingsPage() {
  const { userName, setUserName, userEmail, setUserEmail, usdToTwd, setUsdToTwd, netWorthGoal, setNetWorthGoal, setLastExportDate, reportSchedule, setReportSchedule, lastReportSent, setOnboardingDone, dividendReminder, setDividendReminder } = useSettingsContext();
  const { stockItems, setStockItems } = useStockContext();
  const { stakingItems, setStakingItems, loans, setLoans, borrowingLimits, setBorrowingLimits } = useLoanContext();
  const { monthlyRecords, setMonthlyRecords, cashflowTemplate, setCashflowTemplate, annualEntries, setAnnualEntries, customCategories, setCustomCategories } = useCashFlowContext();
  const { assets, liabilities, snapshots, replaceAssets, replaceLiabilities, replaceSnapshots } = useAssetContext();
  const { soldStocks, setSoldStocks } = useStockContext();
  const { toast } = useToast();
  const { data: session, status: sessionStatus } = useSession();
  const isGoogleLinked = sessionStatus === 'authenticated' && !!session;

  const [localName, setLocalName] = useState(userName);
  const [localEmail, setLocalEmail] = useState(userEmail);
  const [localUsdRate, setLocalUsdRate] = useState(usdToTwd.toString());
  const [saved, setSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 待確認匯入的備份內容（以站內確認視窗取代瀏覽器原生 confirm）
  const [pendingBackup, setPendingBackup] = useState<Parameters<typeof applyBackup>[0] | null>(null);

  const handleResetGuides = () => {
    resetGuideStorage();
    setOnboardingDone(false);
    toast(
      isDemoAssets(assets) || assets.every(c => c.items.length === 0)
        ? '已重新開啟新手引導，回到首頁即可看到歡迎視窗與入門清單'
        : '已重新開啟入門清單與各頁說明，回到首頁即可看到',
    );
  };

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [saved]);

  // 姓名/Email 的 Google 同步邏輯在 AppContext 全域處理（不依賴是否造訪過此頁）；
  // 這裡只需讓本地顯示值跟著 context 走
  useEffect(() => {
    if (!isGoogleLinked) return;
    setLocalName(userName);
    setLocalEmail(userEmail);
  }, [isGoogleLinked, userName, userEmail]);

  // 雲端模式下匯率在頁面掛載後才載入；輸入框要跟著 context 更新，
  // 否則會停在預設值 32，且「儲存設定」可按，一按就把雲端的匯率蓋回 32
  useEffect(() => {
    setLocalUsdRate(usdToTwd.toString());
  }, [usdToTwd]);

  const handleSave = () => {
    if (!isGoogleLinked) {
      setUserName(localName.trim());
      setUserEmail(localEmail.trim());
    }
    const rate = parseFloat(localUsdRate);
    if (!isNaN(rate) && rate > 0) setUsdToTwd(rate);
    setSaved(true);
    toast('個人資訊已儲存');
  };

  const hasChanges =
    (!isGoogleLinked && (localName !== userName || localEmail !== userEmail)) ||
    parseFloat(localUsdRate) !== usdToTwd;

  const handleExport = () => {
    const backup = buildBackup({
      assets,
      liabilities,
      snapshots,
      stakingItems,
      loans,
      stockItems,
      soldStocks,
      monthlyRecords,
      cashflowTemplate,
      annualEntries,
      borrowingLimits,
      customCategories,
      netWorthGoal,
      usdToTwd,
      userName,
      userEmail,
    });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compass-backup-${localDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setLastExportDate(localDateStr());
    toast('備份已下載');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        if (!data.version || !data.assets) {
          toast('無效的備份檔案');
          return;
        }
        setPendingBackup(data);
      } catch {
        toast('解析備份失敗，請確認檔案格式');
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
      const { hasCloudFailure } = await applyBackup(data, {
        replaceAssets, replaceLiabilities, replaceSnapshots,
        setStakingItems, setLoans, setStockItems, setSoldStocks,
        setMonthlyRecords, setCashflowTemplate, setAnnualEntries,
        setBorrowingLimits, setCustomCategories, setNetWorthGoal,
        setUsdToTwd: (v) => { setUsdToTwd(v); setLocalUsdRate(v.toString()); },
        setUserName: (v) => { setUserName(v); setLocalName(v); },
        setUserEmail: (v) => { setUserEmail(v); setLocalEmail(v); },
      }, { allowIdentityOverride: !isGoogleLinked });

      if (hasCloudFailure) {
        toast('備份已匯入，但雲端同步的部分失敗，請稍後再試', 'error');
      } else {
        toast('備份已成功匯入');
      }
    } catch {
      toast('匯入備份失敗，請稍後再試', 'error');
    }
  };

  return (
    <>
      {pendingBackup && (
        <ConfirmDialog
          message="匯入備份將覆蓋目前所有資料（資產、負債、股票、貸款、收支等），此操作無法還原。確定要繼續嗎？"
          onConfirm={() => { void confirmImport(); }}
          onCancel={() => setPendingBackup(null)}
        />
      )}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">個人資訊設定</h1>
        <p className="text-sm text-gray-500 mt-1">
          {isGoogleLinked ? '姓名與信箱已與您的 Google 帳號同步' : '管理您的個人資料，資料僅儲存在本地設備中'}
        </p>
      </div>

      <div className="max-w-2xl space-y-8">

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
                  {localName ? localName.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <div className="text-white">
                <h2 className="font-bold text-lg">{localName || '使用者'}</h2>
                <p className="text-sm text-white/70">{localEmail || '尚未設定信箱'}</p>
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
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <User className="w-4 h-4 text-gray-400" />
                使用者名稱
              </label>
              <input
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

            {/* Email Field */}
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <Mail className="w-4 h-4 text-gray-400" />
                個人信箱
              </label>
              <input
                type="email"
                value={localEmail}
                onChange={e => setLocalEmail(e.target.value)}
                placeholder="your@email.com"
                disabled={isGoogleLinked}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all bg-gray-50 focus:bg-white disabled:opacity-70 disabled:cursor-not-allowed"
              />
              <p className="text-xs text-gray-400 mt-1.5">
                {isGoogleLinked ? '來自 Google 帳號，寄送報表時將作為收件人' : '寄送資產報表時將自動使用此信箱作為收件人'}
              </p>
            </div>

            {/* USD/TWD Rate Field */}
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <DollarSign className="w-4 h-4 text-gray-400" />
                USD / TWD 匯率
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={localUsdRate}
                  onChange={e => setLocalUsdRate(e.target.value)}
                  placeholder="32"
                  className="w-40 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all bg-gray-50 focus:bg-white"
                />
                <span className="text-sm text-gray-500">1 USD = {localUsdRate || '32'} TWD</span>
              </div>
              <p className="text-xs text-gray-400 mt-1.5">用於換算美股市值與質押擔保品（TWD）</p>
            </div>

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

        {/* Backup Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-indigo-600" />
              <h3 className="text-base font-bold text-gray-900">資料備份與還原</h3>
            </div>
            <p className="text-sm text-gray-500 mt-1">將所有資產、負債、質押、股票等資料匯出為 JSON 檔案</p>
          </div>
          <div className="p-6 flex flex-col sm:flex-row gap-4">
            <button
              onClick={handleExport}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-200"
            >
              <Download className="w-4 h-4" />
              匯出備份 (JSON)
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              <Upload className="w-4 h-4" />
              匯入備份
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

        {/* Report Schedule Card */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-indigo-600" />
              <h3 className="text-base font-bold text-gray-900">自動報表排程</h3>
            </div>
            <p className="text-sm text-gray-500 mt-1">設定定期自動寄送資產報表至您的信箱</p>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">寄送頻率</label>
              <div className="flex gap-3 flex-wrap">
                {(['none', 'weekly', 'monthly'] as const).map(opt => {
                  const labels = { none: '不自動寄送', weekly: '每週', monthly: '每月' };
                  const isSelected = reportSchedule === opt;
                  return (
                    <button
                      key={opt}
                      onClick={() => setReportSchedule(opt)}
                      className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-200'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50'
                      }`}
                    >
                      {labels[opt]}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-gray-400 mt-2">
                {reportSchedule === 'none' && '目前不會自動寄送報表。'}
                {reportSchedule === 'weekly' && `每週一自動寄送報表至 ${userEmail || '（尚未設定信箱）'}。`}
                {reportSchedule === 'monthly' && `每月 1 日自動寄送報表至 ${userEmail || '（尚未設定信箱）'}。`}
              </p>
            </div>
            {lastReportSent && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                上次寄送時間：{new Date(lastReportSent).toLocaleString('zh-TW')}
              </div>
            )}
            <div className="pt-4 border-t border-gray-100">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dividendReminder}
                  onChange={e => setDividendReminder(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-indigo-600"
                />
                <span>
                  <span className="block text-sm font-medium text-gray-700">除息前 Email 提醒</span>
                  <span className="block text-xs text-gray-400 mt-0.5">
                    持股將在 3 天內除息時寄信通知（每次除息只寄一次），內容含預計可領金額。需登入雲端同步。
                  </span>
                </span>
              </label>
            </div>
            {(reportSchedule !== 'none' || dividendReminder) && !userEmail && (
              <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl text-sm text-amber-700">
                <span>⚠️</span>
                <span>請先在上方設定個人信箱，否則自動報表與除息提醒無法寄出。</span>
              </div>
            )}
          </div>
        </div>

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
              <li>• 報表與提醒信由本站的郵件服務寄到您的 Google 帳號信箱，信件內容包含財務摘要</li>
              <li>• 可隨時在下方刪除帳號，所有雲端資料會永久移除</li>
            </ul>
          ) : (
            <ul className="text-sm text-indigo-700 space-y-1.5">
              <li>• 您的財務資料僅儲存於這個瀏覽器（localStorage），不會上傳到我們的資料庫</li>
              <li>• 查詢股價時，伺服器只會收到股票代號，不會收到持股數量或金額</li>
              <li>• 清除瀏覽器資料將同時移除這些資料，請定期匯出備份</li>
              <li>• 若要跨裝置使用或避免資料遺失，可使用右上角「登入 Google 帳號」啟用雲端同步</li>
            </ul>
          )}
          <p className="text-xs text-indigo-500 mt-3">
            詳見 <Link href="/privacy" className="underline">隱私權政策</Link> 與 <Link href="/terms" className="underline">服務條款</Link>
          </p>
        </div>

        {isGoogleLinked && <DeleteAccountCard />}

      </div>
    </>
  );
}
