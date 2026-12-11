import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandLogo } from '../BrandLogo';
import { SiteFooter } from '../SiteFooter';

/** 公開工具頁的外框:只有品牌列與頁尾,不載入個人資料,伺服器端就輸出完整內容 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50/50 font-sans text-gray-900">
      <header className="bg-white border-b border-gray-200 no-print">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex h-14 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandLogo className="w-8 h-8" />
            <span className="text-lg font-bold">資產羅盤</span>
          </Link>
          <Link href="/" className="text-sm font-medium text-indigo-600 hover:underline">
            開啟資產總覽
          </Link>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>
      <SiteFooter widthClass="max-w-5xl" />
    </div>
  );
}
