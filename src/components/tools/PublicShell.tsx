import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandLogo } from '../BrandLogo';
import { PUBLIC_TOOLS } from '../../lib/publicTools';
import { SiteFooter } from '../SiteFooter';

/** 公開工具頁的外框:只有品牌列、工具連結與頁尾,不載入個人資料,伺服器端就輸出完整內容 */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50/50 font-sans text-gray-900">
      <header className="bg-white border-b border-gray-200 no-print">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex h-14 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandLogo className="w-8 h-8" />
            <span className="text-lg font-bold">資產羅盤</span>
          </Link>
          <nav aria-label="試算工具" className="flex items-center gap-4 text-sm font-medium text-indigo-600">
            {PUBLIC_TOOLS.map(t => <Link key={t.href} href={t.href} className="hover:underline">{t.short}</Link>)}
          </nav>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>
      <SiteFooter widthClass="max-w-5xl" />
    </div>
  );
}
