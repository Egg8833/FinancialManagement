import type { Metadata } from 'next';
import { DividendTaxCalculator } from '../../../components/tools/DividendTaxCalculator';
import { FaqList, ToolArticle, ToolJsonLd, ToolSection, type Faq } from '../../../components/tools/ToolArticle';
import { DIVIDEND_CREDIT_CAP, DIVIDEND_CREDIT_RATE, SEPARATE_RATE, TAX_BRACKETS } from '../../../lib/dividendTax';
import { LATEST_TAX_YEAR, taxRulesFor } from '../../../lib/incomeTax';
import { NHI_RATE, NHI_THRESHOLD } from '../../../lib/performanceCalc';
import { SITE_INFO } from '../../../lib/siteInfo';

const PATH = '/tools/dividend-tax';
const TITLE = `股利所得稅試算：合併還是分開計稅（${LATEST_TAX_YEAR} 年所得）`;
const DESCRIPTION = '輸入股利和薪資，比較合併計稅與 28% 分開計稅哪個省，並算出二代健保補充保費和實際到手的股利。可用持股自動估算，免登入。';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: PATH, siteName: SITE_INFO.siteName, locale: 'zh_TW', type: 'website' },
  twitter: { card: 'summary_large_image' },
};

const n = (v: number) => v.toLocaleString('zh-TW');
/** 去掉浮點誤差,例如 11.5、2.11 */
const pct = (v: number) => `${Number((v * 100).toFixed(2))}%`;

const rules = taxRulesFor(LATEST_TAX_YEAR);
/** 抵減稅額碰到上限時的股利金額(約 94 萬元) */
const creditFullWan = Math.floor(DIVIDEND_CREDIT_CAP / DIVIDEND_CREDIT_RATE / 10_000);

const FAQ: Faq[] = [
  {
    q: '可以一部分合併、一部分分開嗎？',
    a: '不行。同一個申報戶的股利要用同一種方式，選了分開計稅，全家的股利都一起用 28% 計算。',
  },
  {
    q: 'ETF 配息全部都算股利所得嗎？',
    a: '不一定。ETF 的配息可能包含股利所得、利息所得、資本利得和收益平準金，只有屬於股利所得的部分適用本頁的算法。用持股估算時，本頁會把全部配息當成股利所得，所以稅和補充保費可能高估。實際組成請看投信公告的收益分配組成。',
  },
  {
    q: '補充保費不是要改成全年加總計算嗎？',
    a: '衛福部在 2025 年 11 月提出把股利、利息和租金改為年度結算，之後行政院指示暫緩。我們在 2026 年 12 月查證時仍未實施，所以本頁照現行規定，逐次判斷是否達 2 萬元。',
  },
  {
    q: '美股的股利也能這樣算嗎？',
    a: '不行。美股等海外股利屬於海外所得，不適用合併或分開計稅，請不要填進來。',
  },
  {
    q: '為什麼和報稅系統的結果不同？',
    a: '本頁只用免稅額、標準扣除額和薪資特別扣除額估算，沒有計入利息、租金等其他所得，也沒有計入列舉扣除、幼兒學前、長期照顧、基本生活費差額和最低稅負制。實際稅額以財政部報稅系統為準。',
  },
  {
    q: '我輸入的資料會被上傳嗎？',
    a: '薪資、股利和張數只在你的瀏覽器裡計算，不會上傳。用持股估算時，只有股票代號會送到我們的伺服器查詢配息。',
  },
];

export default function DividendTaxToolPage() {
  return (
    <>
      <ToolJsonLd name="股利所得稅與健保補充保費試算" path={PATH} description={DESCRIPTION} faq={FAQ} />

      <h1 className="text-2xl sm:text-3xl font-bold">股利所得稅與健保補充保費試算</h1>
      <p className="mt-2 mb-6 text-base text-gray-600 max-w-2xl">
        股利要合併還是分開計稅？扣掉稅和補充保費後剩多少？以 {LATEST_TAX_YEAR} 年所得、{LATEST_TAX_YEAR + 1} 年 5 月申報的規定計算。
      </p>

      <DividendTaxCalculator />

      <ToolArticle>
        <ToolSection title="兩種計稅方式差在哪">
          <ul className="list-disc pl-6 space-y-2">
            <li>
              <strong className="text-gray-900">合併計稅：</strong>
              股利加進其他所得一起算稅，再用股利的 {pct(DIVIDEND_CREDIT_RATE)} 抵減稅額，每戶最多抵 {n(DIVIDEND_CREDIT_CAP)} 元。抵減超過應繳稅額時可以退稅。
            </li>
            <li>
              <strong className="text-gray-900">分開計稅：</strong>
              股利單獨用 {pct(SEPARATE_RATE)} 計算，不影響其他所得的稅率，也沒有抵減。
            </li>
          </ul>
        </ToolSection>

        <ToolSection title="用你的稅率快速判斷">
          <p>先看加上股利後落在哪一級。抵減沒有碰到上限時（股利約 {creditFullWan} 萬元以內），那一級的股利在合併計稅下的實際負擔如下：</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-3 font-medium">綜合所得淨額</th>
                  <th className="py-2 pr-3 font-medium">稅率</th>
                  <th className="py-2 pr-3 font-medium">合併的實際負擔</th>
                  <th className="py-2 font-medium">比 {pct(SEPARATE_RATE)}</th>
                </tr>
              </thead>
              <tbody>
                {TAX_BRACKETS.map(({ upTo, rate }, i) => {
                  const burden = rate - DIVIDEND_CREDIT_RATE;
                  return (
                    <tr key={rate} className="border-b border-gray-100 last:border-0">
                      <td className="py-2 pr-3">{Number.isFinite(upTo) ? `${n(upTo)} 元以下` : `超過 ${n(TAX_BRACKETS[i - 1].upTo)} 元`}</td>
                      <td className="py-2 pr-3">{pct(rate)}</td>
                      <td className="py-2 pr-3">{burden < 0 ? `${pct(burden)}（少繳稅）` : pct(burden)}</td>
                      <td className="py-2">{burden < SEPARATE_RATE ? '低，合併較省' : '高，分開較省'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>股利很多、抵減已經用滿 {n(DIVIDEND_CREDIT_CAP)} 元時，超過的部分就沒有抵減。這時稅率 30% 的人也可能分開比較省，直接用上面的試算最準。</p>
        </ToolSection>

        <ToolSection title="二代健保補充保費怎麼算">
          <p>
            單次領到的股利達 {n(NHI_THRESHOLD)} 元，就要用<strong className="text-gray-900">全額</strong>乘上 {pct(NHI_RATE)}，不是只算超過的部分。單次未達 {n(NHI_THRESHOLD)} 元不用繳。
          </p>
          <p>
            例如單次領 {n(NHI_THRESHOLD)} 元，補充保費是 {n(NHI_THRESHOLD * NHI_RATE)} 元。同一年領很多次，每次分開判斷；同一次配發的現金股利和股票股利則要合在一起看。
          </p>
        </ToolSection>

        <ToolSection title={`${LATEST_TAX_YEAR} 年所得適用的扣除額`}>
          <ul className="list-disc pl-6 space-y-1">
            <li>免稅額：每人 {n(rules.exemption)} 元</li>
            <li>標準扣除額：單身 {n(rules.standardSingle)} 元，有配偶 {n(rules.standardMarried)} 元</li>
            <li>薪資所得特別扣除額：每人最多 {n(rules.salaryDeduction)} 元</li>
          </ul>
        </ToolSection>

        <ToolSection title="常見問題">
          <FaqList items={FAQ} />
          <p className="text-sm text-gray-500">
            資料來源：
            <a href="https://gazette.nat.gov.tw/EG_FileManager/eguploadpub/eg031224/ch04/type3/gov30/num12/Eg.htm" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">財政部 {rules.rocYear} 年度公告</a>
            、
            <a href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=G0340003&amp;flno=15" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">所得稅法第 15 條</a>
            、
            <a href="https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=L0060027" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">補充保險費扣取辦法</a>
            。本頁內容更新於 2026 年 12 月 11 日。
          </p>
        </ToolSection>
      </ToolArticle>
    </>
  );
}
