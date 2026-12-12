"use client";

import { useSession } from 'next-auth/react';
import { signInWithGoogle } from '../../lib/googleSignIn';
import { Bell, CheckCircle } from 'lucide-react';
import { primaryButton } from '../ui/Field';
import { SignInConsentNote } from '../SignInConsentNote';
import { useSettingsContext } from '../../context/SettingsContext';
import { useBillsContext } from '../../context/BillsContext';

/** 設定頁:自動報表排程與除息提醒 */
export function ReportScheduleCard() {
  const {
    userEmail, reportSchedule, setReportSchedule, lastReportSent, dividendReminder, setDividendReminder,
    priceAlertEmail, setPriceAlertEmail,
  } = useSettingsContext();
  const { billReminder, setBillReminder } = useBillsContext();
  // 信件由伺服器寄到 Google 登入信箱,沒登入就不可能寄出,所以直接停用
  const { status } = useSession();
  const signedIn = status === 'authenticated';
  const email = signedIn ? userEmail : '';
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <Bell className="w-5 h-5 text-indigo-600" />
          <h3 className="text-base font-bold text-gray-900">自動報表與提醒</h3>
        </div>
        <p className="text-sm text-gray-500 mt-1">{signedIn ? `寄到你的登入信箱 ${email}` : '登入後，可以定期收到資產報表與繳費、除息、到價提醒'}</p>
      </div>
      <div className="p-6 space-y-4">
        {status === 'unauthenticated' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-indigo-50 border border-indigo-100 px-4 py-3">
            <div className="flex-1 min-w-52">
              <p className="text-sm text-indigo-900">信件會寄到登入的 Google 信箱，所以要先登入才能使用。</p>
              <SignInConsentNote className="mt-1" />
            </div>
            <button onClick={() => { void signInWithGoogle(); }} className={primaryButton}>登入後啟用</button>
          </div>
        )}
        <fieldset disabled={!signedIn} className="space-y-4 disabled:opacity-50">
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">寄送頻率</p>
          <div className="flex gap-3 flex-wrap">
            {(['none', 'weekly', 'monthly'] as const).map(opt => {
              const labels = { none: '不自動寄送', weekly: '每週', monthly: '每月' };
              const isSelected = signedIn ? reportSchedule === opt : opt === 'none';
              return (
                <button
                  key={opt}
                  aria-pressed={isSelected}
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
            {signedIn && reportSchedule === 'none' && '目前不會自動寄送報表。'}
            {signedIn && reportSchedule === 'weekly' && `每週一自動寄送報表至 ${email}。`}
            {signedIn && reportSchedule === 'monthly' && `每月 1 日自動寄送報表至 ${email}。`}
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
              checked={signedIn && dividendReminder}
              onChange={e => setDividendReminder(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-indigo-600"
            />
            <span>
              <span className="block text-sm font-medium text-gray-700">除息前 Email 提醒</span>
              <span className="block text-xs text-gray-400 mt-0.5">
                持股將在 3 天內除息時寄信通知（每次除息只寄一次），內容含預計可領金額。
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 cursor-pointer mt-3">
            <input
              type="checkbox"
              checked={signedIn && priceAlertEmail}
              onChange={e => setPriceAlertEmail(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-indigo-600"
            />
            <span>
              <span className="block text-sm font-medium text-gray-700">到價提醒 Email</span>
              <span className="block text-xs text-gray-400 mt-0.5">
                持股觸及股票頁設定的目標價或停損價時寄信（每日檢查一次，同一價位只通知一次）。
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 cursor-pointer mt-3">
            <input
              type="checkbox"
              checked={signedIn && billReminder}
              onChange={e => setBillReminder(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-indigo-600"
            />
            <span>
              <span className="block text-sm font-medium text-gray-700">信用卡與保費繳費提醒 Email</span>
              <span className="block text-xs text-gray-400 mt-0.5">
                信用卡繳款截止前 3 天、保費繳費日前 7 天寄信通知（每期只寄一次；信用卡按「已繳」後不再提醒）。
              </span>
            </span>
          </label>
        </div>
        </fieldset>
      </div>
    </div>
  );
}
