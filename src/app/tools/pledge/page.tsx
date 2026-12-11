import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { PledgeCalculator } from '../../../components/tools/PledgeCalculator';
import { PLEDGE_CALL_RATIO, PLEDGE_WARN_RATIO } from '../../../lib/pledgeCalc';
import { SITE_INFO, resolveSiteUrl } from '../../../lib/siteInfo';

const PATH = '/tools/pledge';
const TITLE = '股票質押維持率試算：還能跌多少才會追繳';
const DESCRIPTION = '輸入股票代號、張數和借款金額，立即算出質押維持率、追繳股價，以及需要還款或補繳多少。支援多檔擔保品，免登入。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PATH, siteName: SITE_INFO.siteName, locale: 'zh_TW', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

const FAQ = [
  {
    q: '融資維持率已經降到 120%，質押也跟著降嗎？',
    a: `證交所自 2026 年 11 月 24 日起，把信用交易（融資融券）的整戶擔保維持率最低標準由 130% 調降為 120%。股票質押是另一種借款，我們查到的報導都只提到信用交易，沒有說明質押是否適用。本頁仍以常見的 ${PLEDGE_CALL_RATIO}% 計算，你的實際追繳線請看借款契約或詢問券商。`,
  },
  {
    q: '除息會影響維持率嗎？',
    a: '會。除息當天股價會扣掉股利，擔保品市值變少，維持率就跟著下降。維持率已經偏低時，除息前先預留一些空間比較安全。',
  },
  {
    q: '有好幾檔擔保品，要怎麼算？',
    a: '同一家券商的擔保品市值加總後，再除以借款總額。本頁的「碰到追繳線時的股價」假設每一檔跌幅相同；實際上各檔漲跌不同，請以加總後的維持率為準。不同券商的擔保品不能互相抵用，要分開試算。',
  },
  {
    q: '為什麼算出來和券商顯示的不一樣？',
    a: '常見原因有三個：券商可能把應付利息也算進借款、使用的股價時間不同，或對部分股票的市值打折計算。請以券商的數字為準。',
  },
  {
    q: '我輸入的資料會被上傳嗎？',
    a: '借款金額和張數只在你的瀏覽器裡計算，不會上傳。只有股票代號會送到我們的伺服器查詢股價。',
  },
];

export default function PledgeToolPage() {
  const url = `${resolveSiteUrl(process.env)}${PATH}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication', name: '股票質押維持率試算', url, description: DESCRIPTION, inLanguage: 'zh-TW',
        applicationCategory: 'FinanceApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: 0, priceCurrency: 'TWD' },
      },
      {
        '@type': 'FAQPage', url, inLanguage: 'zh-TW',
        mainEntity: FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

      <h1 className="text-2xl sm:text-3xl font-bold">股票質押維持率試算</h1>
      <p className="mt-2 mb-6 text-base text-gray-600 max-w-2xl">
        看看股價還能跌多少才會被追繳，以及到時候要準備多少錢。下面先放了一組範例數字，改成你的就好。
      </p>

      <PledgeCalculator />

      <article className="mt-14 max-w-2xl space-y-10 text-base leading-7 text-gray-700">
        <Section title="維持率怎麼算">
          <p className="font-semibold text-gray-900">維持率 = 擔保品市值 ÷ 借款金額 × 100%</p>
          <p>例如質押 10 張股價 100 元的股票，市值是 100 萬元。借 60 萬元時，維持率是 100 ÷ 60 = 166.7%。</p>
          <p>
            借款金額不變，所以股價跌多少，維持率就等比例下降多少。股價跌到 78 元時，市值剩 78 萬元，維持率就是 {PLEDGE_CALL_RATIO}%。
          </p>
        </Section>

        <Section title={`${PLEDGE_CALL_RATIO}% 和 ${PLEDGE_WARN_RATIO}% 代表什麼`}>
          <ul className="list-disc pl-6 space-y-2">
            <li><strong className="text-gray-900">{PLEDGE_CALL_RATIO}%：常見的追繳線。</strong>低於這條線，券商會通知你補錢或補股票，沒有在期限內補足，擔保品可能被賣出。</li>
            <li><strong className="text-gray-900">{PLEDGE_WARN_RATIO}%：借到六成時的起始水位。</strong>一般最多可借擔保品市值的六成，換算起始維持率約 {PLEDGE_WARN_RATIO}%。低於它，代表已經比借滿時更接近追繳，本頁標示為「警戒」。</li>
          </ul>
          <p>可借成數、追繳線和補繳期限依券商與契約而異，請以你的契約為準。</p>
        </Section>

        <Section title="維持率太低時可以怎麼做">
          <ul className="list-disc pl-6 space-y-2">
            <li><strong className="text-gray-900">還一部分借款。</strong>需要的現金通常比較少，也能減少利息。</li>
            <li><strong className="text-gray-900">補繳擔保品。</strong>手上有其他股票時不必動用現金，但之後下跌時，補進去的股票也會一起承擔風險。</li>
          </ul>
          <p>兩種做法各要多少，上面的試算在維持率低於 {PLEDGE_WARN_RATIO}% 時會直接列出來。</p>
        </Section>

        <Section title="常見問題">
          <dl className="space-y-6">
            {FAQ.map(({ q, a }) => (
              <div key={q}>
                <dt className="font-semibold text-gray-900">{q}</dt>
                <dd className="mt-1">{a}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-gray-500">
            融資新制參考：
            <a href="https://udn.com/news/story/7251/9896459" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">聯合新聞網報導</a>
            。本頁內容更新於 2026 年 12 月 11 日。
          </p>
        </Section>

        <Section title="不想每天自己算">
          <p>
            <Link href="/" className="text-indigo-600 hover:underline">資產羅盤</Link>
            會用最新股價更新你的維持率，並把借款、持股、存款和貸款放在同一頁。登入後，維持率低於警戒線時會寄 Email 提醒。
          </p>
        </Section>
      </article>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}
