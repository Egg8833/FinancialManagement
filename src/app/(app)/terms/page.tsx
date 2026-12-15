import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, LegalSection, LegalList } from '../../../components/legal/LegalPage';
import { SITE_INFO } from '../../../lib/siteInfo';
import { EMAIL_FEATURE_PUBLIC } from '../../../lib/emailAccess';

// (app) 外框預設 noindex,法律頁面是公開內容,設回可收錄
export const metadata: Metadata = {
  title: '服務條款',
  description: '使用資產羅盤前請先閱讀的服務條款：服務內容、使用者責任、免責聲明與準據法。',
  robots: { index: true, follow: true },
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  const { siteName, operatorName, contactEmail, court } = SITE_INFO;
  return (
    <LegalPage title="服務條款">
      <p>
        歡迎使用 {siteName}（以下稱「本服務」），本服務由 {operatorName}（以下稱「我們」）營運。
        開始使用本服務，即表示您已閱讀、了解並同意遵守本條款及
        <Link href="/privacy" className="text-indigo-600 hover:underline">隱私權政策</Link>。如果您不同意，請停止使用。
      </p>

      <LegalSection title="一、服務內容">
        <p>
          本服務是個人財務記錄與試算工具，提供資產負債記錄、現金流管理、投資持股追蹤、貸款與質押試算、財務健康分數、
          FIRE 退休試算{EMAIL_FEATURE_PUBLIC ? '、報表與提醒信' : ''}等功能。我們可以隨時新增、修改或停止部分功能。
        </p>
      </LegalSection>

      <LegalSection title="二、非投資建議（重要）">
        <LegalList items={[
          '本服務不是證券投資顧問，不提供任何個別證券的價值分析、推介或買賣建議，也不代客操作。',
          '健康分數、FIRE 試算、再平衡比例、蒙地卡羅模擬、還款策略、稅費預估等內容，都是依照您輸入的資料與一般公式計算出來的參考數字，不代表未來績效，也不保證能達成。',
          '所有投資、借貸、質押等財務決定，請您自行判斷，或諮詢合法的專業人士，並自行承擔一切損益。',
        ]} />
      </LegalSection>

      <LegalSection title="三、報價、計算與提醒的限制">
        <LegalList items={[
          '股價、匯率、配息等市場資料來自 Yahoo Finance、臺灣證券交易所等第三方，可能延遲、中斷或有誤。實際價格請以券商或交易所為準。',
          EMAIL_FEATURE_PUBLIC
            ? '質押維持率、追繳提醒、到價提醒、報表等電子郵件，可能因為報價錯誤、系統故障、郵件被歸類為垃圾郵件等原因延遲或沒有寄達。請不要把本服務當作唯一的風險控管工具，券商的正式通知優先。'
            : '質押維持率、追繳提醒、到價提醒等通知，可能因為報價錯誤、系統故障等原因延遲或沒有顯示。請不要把本服務當作唯一的風險控管工具，券商的正式通知優先。',
          '稅費、利息、還款金額等計算結果只是估算，正式金額請以金融機構和稅務機關為準。',
        ]} />
      </LegalSection>

      <LegalSection title="四、帳號與資料">
        <LegalList items={[
          '雲端模式需要以 Google 帳號登入。請妥善保管您的帳號，透過您帳號進行的操作都視為您本人的行為。',
          '您輸入的資料屬於您所有。您授權我們在提供本服務的必要範圍內儲存與處理這些資料。',
          '本機模式的資料只存在您的瀏覽器，我們無法替您救回；雲端模式也可能因為不可抗力而遺失資料。請定期使用匯出功能自行備份。',
          '您可以隨時在「設定」頁刪除帳號，刪除後所有雲端資料會永久移除，無法復原。',
        ]} />
      </LegalSection>

      <LegalSection title="五、禁止行為">
        <p>使用本服務時，您不得：</p>
        <LegalList items={[
          '以自動化程式大量呼叫本服務的 API（例如把報價 API 當作資料來源轉售或另作他用）',
          '嘗試存取他人的帳號或資料，或干擾、破壞本服務的運作',
          '利用本服務從事任何違法行為',
        ]} />
        <p>違反時，我們可以限制或終止您的使用，不另行通知。</p>
      </LegalSection>

      <LegalSection title="六、服務提供與免責">
        <LegalList items={[
          '本服務依「現況」提供，我們不保證服務不中斷、沒有錯誤，也不保證計算結果完全正確或符合您的特定需求。',
          '在法律允許的最大範圍內，因使用或無法使用本服務（包括資料錯誤、遺失、提醒延遲或未送達）造成的任何直接或間接損失，我們不負賠償責任。但因我們的故意或重大過失造成的損害，不在此限。',
          '我們可能因維護、升級或不可抗力暫停服務，也可能在事先公告後終止本服務；終止前會提供合理期間讓您匯出資料。',
        ]} />
      </LegalSection>

      <LegalSection title="七、條款修訂">
        <p>我們可能修訂本條款，修訂後會公告在本頁。修訂後繼續使用本服務，即表示您同意修訂後的條款。</p>
      </LegalSection>

      <LegalSection title="八、準據法與管轄">
        <p>本條款以中華民國法律為準據法。因本條款發生爭議時，雙方同意以{court}為第一審管轄法院。</p>
      </LegalSection>

      <LegalSection title="九、聯絡我們">
        <p>營運者：{operatorName}<br />聯絡信箱：{contactEmail}</p>
      </LegalSection>
    </LegalPage>
  );
}
