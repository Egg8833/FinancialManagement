import type { ReactNode } from 'react';
import { resolveSiteUrl } from '../../lib/siteInfo';

/** 公開工具頁的說明文章:章節、常見問題與給搜尋引擎/AI 讀的結構化資料 */

export type Faq = { q: string; a: string };

export function ToolArticle({ children }: { children: ReactNode }) {
  return <article className="mt-14 max-w-2xl space-y-10 text-base leading-7 text-gray-700">{children}</article>;
}

export function ToolSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <dl className="space-y-6">
      {items.map(({ q, a }) => (
        <div key={q}>
          <dt className="font-semibold text-gray-900">{q}</dt>
          <dd className="mt-1">{a}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 只在伺服器端使用(讀 process.env 取得網址) */
export function ToolJsonLd({ name, path, description, faq }: { name: string; path: string; description: string; faq: Faq[] }) {
  const url = `${resolveSiteUrl(process.env)}${path}`;
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication', name, url, description, inLanguage: 'zh-TW',
        applicationCategory: 'FinanceApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: 0, priceCurrency: 'TWD' },
      },
      {
        '@type': 'FAQPage', url, inLanguage: 'zh-TW',
        mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
