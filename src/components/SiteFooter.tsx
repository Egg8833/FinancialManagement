import Link from 'next/link';
import { INVESTMENT_DISCLAIMER, QUOTE_SOURCE_NOTICE, SITE_INFO } from '../lib/siteInfo';

export function SiteFooter({ widthClass = 'max-w-7xl' }: { widthClass?: string }) {
  return (
    <footer className={`${widthClass} mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 text-xs text-gray-400 space-y-1.5 border-t border-gray-100`}>
      <p>{INVESTMENT_DISCLAIMER}</p>
      <p>{QUOTE_SOURCE_NOTICE}</p>
      <p className="flex flex-wrap gap-x-3 gap-y-1">
        <span>© {new Date().getFullYear()} {SITE_INFO.siteName}</span>
        <Link href="/tools/pledge" className="hover:text-indigo-600 hover:underline">股票質押維持率試算</Link>
        <Link href="/privacy" className="hover:text-indigo-600 hover:underline">隱私權政策</Link>
        <Link href="/terms" className="hover:text-indigo-600 hover:underline">服務條款</Link>
      </p>
    </footer>
  );
}
