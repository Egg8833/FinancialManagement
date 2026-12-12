import type { ReactNode } from 'react';
import Link from 'next/link';
import { SITE_INFO } from '../../lib/siteInfo';

export function LegalPage({ title, updatedDate, children }: { title: string; updatedDate?: string; children: ReactNode }) {
  return (
    <article className="max-w-3xl mx-auto bg-white rounded-2xl border border-gray-100 shadow-sm px-6 py-8 sm:px-10">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      <p className="text-sm text-gray-500 mt-2">
        生效日期：{SITE_INFO.effectiveDate}{updatedDate && `；最後更新：${updatedDate}`}
      </p>
      <div className="mt-8 space-y-8 text-[15px] leading-7 text-gray-700">{children}</div>
      <div className="mt-10 pt-6 border-t border-gray-100 flex flex-wrap gap-4 text-sm">
        <Link href="/privacy" className="text-indigo-600 hover:underline">隱私權政策</Link>
        <Link href="/terms" className="text-indigo-600 hover:underline">服務條款</Link>
        <Link href="/" className="text-gray-500 hover:underline">回到首頁</Link>
      </div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-gray-900 mb-3">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function LegalList({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc pl-6 space-y-1.5">
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ul>
  );
}
