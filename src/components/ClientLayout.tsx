"use client";

import { ReactNode, useDeferredValue, useEffect, useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { SessionProvider, useSession } from 'next-auth/react';
import { Navbar } from './Navbar';
import { DataManager } from './DataManager';
import { BackupBanner } from './BackupBanner';
import { DemoModeBar } from './DemoModeBar';
import { QuickEntryButton } from './QuickEntryButton';
import { useSettingsContext } from '../context/SettingsContext';
import { AppProvider, usePortfolioSummary } from '../context/AppContext';
import { StockProvider } from '../context/StockContext';
import { ToastProvider } from '../context/ToastContext';
import { RepositoryProvider, useRepositories } from '../context/RepositoryContext';
import { AppStateProvider } from '../context/AppStateContext';
import { OnboardingWizard } from './OnboardingWizard';
import { ImportPromptModal } from './ImportPromptModal';
import BottomTabBar from './BottomTabBar';
import { SiteFooter } from './SiteFooter';
import { AppShellSkeleton, MainSkeleton } from './AppShellSkeleton';
import { visitedCookieString } from '../lib/landing';
import { waitForSession } from '../lib/guestHint';
import { signInWithGoogle } from '../lib/googleSignIn';
import { useNumberWheelGuard } from '../hooks/useNumberWheelGuard';

/** 法律頁面(隱私權政策、服務條款)不顯示新手引導、匯入提示等彈窗,方便從 Google 同意畫面直接開啟閱讀 */
const LEGAL_PATHS = new Set(['/privacy', '/terms']);

// ─── 頂部 Progress Bar ─────────────────────────────────────────────────────────

function RouteProgressBar() {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPathRef = useRef(pathname);

  useEffect(() => {
    if (pathname === prevPathRef.current) return;
    prevPathRef.current = pathname;

    // 開始 loading
    setProgress(0);
    setVisible(true);
    if (timerRef.current) clearTimeout(timerRef.current);

    // 模擬進度：快速到 80%，然後停住等頁面完成
    let p = 0;
    const tick = () => {
      p = p < 70 ? p + 15 : p < 85 ? p + 3 : p;
      setProgress(p);
      if (p < 85) timerRef.current = setTimeout(tick, 80);
    };
    tick();

    // 頁面 children 更新後完成
    const done = setTimeout(() => {
      setProgress(100);
      setTimeout(() => setVisible(false), 300);
    }, 350);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      clearTimeout(done);
    };
  }, [pathname]);

  if (!visible) return null;

  return (
    <div
      className="fixed top-0 left-0 z-100 h-0.5 bg-indigo-500 transition-all duration-200 ease-out"
      style={{ width: `${progress}%`, opacity: progress >= 100 ? 0 : 1 }}
    />
  );
}

function ClientLayoutContent({ children }: { children: ReactNode }) {
  const { showValues, setShowValues } = useSettingsContext();
  const pathname = usePathname();
  const isLegalPage = LEGAL_PATHS.has(pathname);
  const [mounted, setMounted] = useState(false);
  const { status: sessionStatus } = useSession();
  const { mode, guestHinted } = useRepositories();
  const { assetsLoading, syncing } = usePortfolioSummary();

  useEffect(() => {
    setMounted(true);
    // 用過 app 的人下次進「/」直接進 app,不再看首頁介紹頁(見 src/proxy.ts)
    document.cookie = visitedCookieString();
  }, []);

  // 介紹頁「已經有帳號？登入」帶 ?login=1 進來:未登入就直接開始 Google 登入
  useEffect(() => {
    if (sessionStatus === 'loading') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('login') !== '1') return;
    url.searchParams.delete('login');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    if (sessionStatus === 'unauthenticated') void signInWithGoogle();
  }, [sessionStatus]);

  // 列印(匯出 PDF)時一律用淺色,印完再恢復
  useEffect(() => {
    let wasDark = false;
    const before = () => {
      wasDark = document.documentElement.classList.contains('dark');
      if (wasDark) document.documentElement.classList.remove('dark');
    };
    const after = () => {
      if (wasDark) document.documentElement.classList.add('dark');
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  // 全局快捷鍵 Alt + P 切換隱私模式
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setShowValues(!showValues);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showValues, setShowValues]);

  // 閒置自動隱私模式 (5分鐘)
  useEffect(() => {
    if (!showValues) return;
    
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setShowValues(false), 5 * 60 * 1000);
    };

    // 手機的點擊、滑動也算「有在操作」;mousemove 很頻繁,節流成每秒最多重設一次
    const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'] as const;
    let lastReset = 0;
    const onMouseMove = () => {
      const now = Date.now();
      if (now - lastReset < 1000) return;
      lastReset = now;
      resetTimer();
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    ACTIVITY_EVENTS.forEach(ev => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', onMouseMove);
      ACTIVITY_EVENTS.forEach(ev => window.removeEventListener(ev, resetTimer));
    };
  }, [showValues, setShowValues]);

  // 掛載前(伺服器輸出與首次 hydration)與登入狀態確認中:顯示靜態外框。
  // 確認前若直接渲染,已登入的使用者會先看到訪客模式的本機/範例資料,再跳成雲端資料。
  // 有本機雲端快取時已直接進雲端模式(見 RepositoryContext);上次確認是未登入時直接顯示訪客資料,都不必等確認。
  // 法律頁面不依賴使用者資料,直接顯示內容(不需 JS 也能閱讀)。
  const ready = mounted && !waitForSession({ sessionStatus, mode, guestHinted });
  // 外框(導覽列、新手引導)先畫出來,頁面內容在背景渲染(可中斷、不會讓畫面卡住一兩秒)
  const contentReady = useDeferredValue(ready);
  if (!ready) {
    return <AppShellSkeleton>{isLegalPage ? children : undefined}</AppShellSkeleton>;
  }

  return (
    <div className="min-h-screen bg-gray-50/50 font-sans text-gray-900 pb-24">
      <RouteProgressBar />
      {/* 正顯示上次的本機快取、等待雲端確認:此時修改不會儲存 */}
      {mode === 'cloud' && syncing && !assetsLoading && (
        <div role="status" className="fixed top-2 left-1/2 -translate-x-1/2 z-100 px-3 py-1 rounded-full bg-gray-900/80 text-white text-xs shadow no-print">
          同步中…
        </div>
      )}
      <Navbar showValues={showValues} onToggleValues={() => setShowValues(!showValues)} />
      {!isLegalPage && <DemoModeBar />}
      <BackupBanner />
      {!isLegalPage && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 flex justify-end gap-2 no-print">
          <DataManager />
        </div>
      )}
      <main key={pathname} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-16 md:pb-5 page-enter">
        {contentReady || isLegalPage ? children : <MainSkeleton />}
      </main>
      <div className="no-print"><SiteFooter /></div>
      {!isLegalPage && <OnboardingWizard />}
      {!isLegalPage && <ImportPromptModal />}
      {!isLegalPage && <QuickEntryButton />}
      <BottomTabBar />
    </div>
  );
}

export function ClientLayout({ children }: { children: ReactNode }) {
  useNumberWheelGuard();
  return (
    <SessionProvider>
      <ToastProvider>
        <RepositoryProvider>
          <AppStateProvider>
            <StockProvider>
              <AppProvider>
                <ClientLayoutContent>{children}</ClientLayoutContent>
              </AppProvider>
            </StockProvider>
          </AppStateProvider>
        </RepositoryProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
