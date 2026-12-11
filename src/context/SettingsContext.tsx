"use client";

import { createContext, useContext, ReactNode, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { useStickyState } from '../hooks/useStickyState';
import { useSyncedState } from '../hooks/useSyncedState';
import type { FireSettings, LifeEvent } from '../types';
import { usdRateOf, type FxRates } from '../lib/fx';

interface SettingsContextType {
  showValues: boolean;
  setShowValues: (v: boolean | ((p: boolean) => boolean)) => void;
  userName: string;
  setUserName: (v: string | ((p: string) => string)) => void;
  userEmail: string;
  setUserEmail: (v: string | ((p: string) => string)) => void;
  /** 美元匯率(由 fxRates.USD 推導,唯讀;股票、股利、質押換算用) */
  usdToTwd: number;
  /** 各外幣匯率(含美元),全站唯一的匯率來源 */
  fxRates: FxRates;
  setFxRates: (v: FxRates | ((p: FxRates) => FxRates)) => void;
  /** 最後自動更新匯率的日期(YYYY-MM-DD) */
  fxUpdatedAt: string;
  setFxUpdatedAt: (v: string) => void;
  /** 每天自動從 Yahoo 更新匯率(含美元匯率) */
  fxAutoUpdate: boolean;
  setFxAutoUpdate: (v: boolean) => void;
  reportSchedule: 'none' | 'weekly' | 'monthly';
  setReportSchedule: (v: 'none' | 'weekly' | 'monthly') => void;
  lastReportSent: string;
  setLastReportSent: (v: string) => void;
  /** 除息前 Email 提醒(伺服器每日排程寄送) */
  dividendReminder: boolean;
  setDividendReminder: (v: boolean) => void;
  /** 到價提醒 Email(伺服器每日排程寄送) */
  priceAlertEmail: boolean;
  setPriceAlertEmail: (v: boolean) => void;
  fireSettings: FireSettings;
  setFireSettings: (v: FireSettings | ((p: FireSettings) => FireSettings)) => void;
  lifeEvents: LifeEvent[];
  setLifeEvents: (v: LifeEvent[] | ((p: LifeEvent[]) => LifeEvent[])) => void;
  onboardingDone: boolean;
  setOnboardingDone: (v: boolean) => void;
  pledgeAlertLastSent: Record<'warning' | 'danger', string>;
  setPledgeAlertLastSent: (v: Record<'warning' | 'danger', string> | ((p: Record<'warning' | 'danger', string>) => Record<'warning' | 'danger', string>)) => void;
  lastExportDate: string;
  setLastExportDate: (v: string) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function useSettingsContext() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettingsContext must be used within a SettingsProvider');
  return ctx;
}

const DEFAULT_FIRE: FireSettings = {
  currentAge: 30, targetRetirementAge: 55,
  annualReturnRate: 6, inflationRate: 2, swr: 4, taxRate: 0,
};

export function SettingsProvider({ children }: { children: ReactNode }) {
  // 裝置專屬，刻意不雲端同步：showValues（隱私顯示開關，各裝置各自獨立較合理）、
  // userName/userEmail（登入時一律顯示 Google 帳號的值，見下方）、
  // lastExportDate（本機操作紀錄）、onboardingDone（已由 hasAnyData 判斷取代，見 OnboardingWizard）
  // lastReportSent 改為雲端同步（見下方 useSyncedState）：伺服器 cron 與任何裝置手動寄送報表都要共用同一個
  // 「今天寄過了沒」狀態，才能避免跨裝置/跨 cron 重複寄信。
  const [showValues, setShowValues] = useStickyState<boolean>(true, 'app-show-values');
  const [localName, setUserName] = useStickyState<string>('', 'app-user-name-v1');
  const [localEmail, setUserEmail] = useStickyState<string>('', 'app-user-email-v1');
  // 登入時姓名/信箱以 Google 帳號為準,只用來顯示、不寫進本機:登出後不會留在共用電腦上
  const { data: session, status: sessionStatus } = useSession();
  const googleName = (sessionStatus === 'authenticated' && session?.user?.name) || '';
  const googleEmail = (sessionStatus === 'authenticated' && session?.user?.email) || '';
  const userName = googleName || localName;
  const userEmail = googleEmail || localEmail;
  // 舊版曾把帳號資料寫進本機,登入時清掉
  useEffect(() => {
    if (googleName && localName === googleName) setUserName('');
    if (googleEmail && localEmail === googleEmail) setUserEmail('');
  }, [googleName, googleEmail, localName, localEmail, setUserName, setUserEmail]);
  const [lastReportSent, setLastReportSent] = useSyncedState<string>('lastReportSent', '', 'app-last-report-sent-v1');
  const [onboardingDone, setOnboardingDone] = useStickyState<boolean>(false, 'compass-onboarding-done');
  const [lastExportDate, setLastExportDate] = useStickyState<string>('', 'app-last-export-v1');

  // 以下登入時雲端同步
  const [fxRates, setFxRates] = useSyncedState<FxRates>('fxRates', {}, 'app-fx-rates-v1');
  const usdToTwd = usdRateOf(fxRates);
  const [fxUpdatedAt, setFxUpdatedAt] = useSyncedState<string>('fxUpdatedAt', '', 'app-fx-updated-v1');
  const [fxAutoUpdate, setFxAutoUpdate] = useSyncedState<boolean>('fxAutoUpdate', true, 'app-fx-auto-v1');
  const [reportSchedule, setReportSchedule] = useSyncedState<'none' | 'weekly' | 'monthly'>('reportSchedule', 'none', 'app-report-schedule-v1');
  const [dividendReminder, setDividendReminder] = useSyncedState<boolean>('dividendReminder', false, 'app-dividend-reminder-v1');
  const [priceAlertEmail, setPriceAlertEmail] = useSyncedState<boolean>('priceAlertEmail', false, 'app-price-alert-email-v1');
  const [fireSettings, setFireSettings] = useSyncedState<FireSettings>('fireSettings', DEFAULT_FIRE, 'app-fire-settings-v1');
  const [lifeEvents, setLifeEvents] = useSyncedState<LifeEvent[]>('lifeEvents', [], 'app-life-events-v1');
  const [pledgeAlertLastSent, setPledgeAlertLastSent] = useSyncedState<Record<'warning' | 'danger', string>>(
    'pledgeAlertLastSent', { warning: '', danger: '' }, 'app-pledge-alert-v1'
  );

  const value = useMemo(() => ({
    showValues, setShowValues,
    userName, setUserName,
    userEmail, setUserEmail,
    usdToTwd,
    fxRates, setFxRates, fxUpdatedAt, setFxUpdatedAt, fxAutoUpdate, setFxAutoUpdate,
    reportSchedule, setReportSchedule,
    lastReportSent, setLastReportSent,
    dividendReminder, setDividendReminder,
    priceAlertEmail, setPriceAlertEmail,
    fireSettings, setFireSettings,
    lifeEvents, setLifeEvents,
    onboardingDone, setOnboardingDone,
    pledgeAlertLastSent, setPledgeAlertLastSent,
    lastExportDate, setLastExportDate,
  }), [showValues, setShowValues, userName, setUserName, userEmail, setUserEmail,
      usdToTwd, fxRates, setFxRates, fxUpdatedAt, setFxUpdatedAt, fxAutoUpdate, setFxAutoUpdate, reportSchedule, setReportSchedule, lastReportSent, setLastReportSent,
      dividendReminder, setDividendReminder, priceAlertEmail, setPriceAlertEmail, fireSettings, setFireSettings, lifeEvents, setLifeEvents,
      onboardingDone, setOnboardingDone,
      pledgeAlertLastSent, setPledgeAlertLastSent, lastExportDate, setLastExportDate]);

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}
