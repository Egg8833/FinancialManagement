import type { ReactNode } from 'react';
import { BrandLogo } from './BrandLogo';
import { ChartSkeleton, KPISkeleton, Skeleton } from './ui/Skeleton';

/**
 * 載入中的外框:伺服器端就能輸出(不讀 localStorage、不依賴登入狀態),
 * 讓使用者在 JS 下載與登入狀態確認期間看到版面,而不是一片空白或一閃而過的訪客資料。
 * children 有值時(例如法律頁面)直接顯示內容,不放骨架。
 */
export function AppShellSkeleton({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50/50 font-sans text-gray-900 pb-24" aria-busy={!children}>
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex h-14 md:h-16 items-center gap-2.5">
          <BrandLogo className="w-8 h-8 md:w-9 md:h-9" />
          <span className="text-lg md:text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-600">
            資產羅盤
          </span>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        {children ?? <MainSkeleton />}
      </main>
    </div>
  );
}

/** 頁面內容區的骨架(外框已顯示、內容還在渲染時也會用到) */
export function MainSkeleton() {
  return (
    <div role="status" aria-label="載入中">
      <Skeleton className="h-7 w-40 mb-5" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPISkeleton />
        <KPISkeleton />
        <KPISkeleton />
        <KPISkeleton />
      </div>
      <ChartSkeleton height="h-64" />
    </div>
  );
}
