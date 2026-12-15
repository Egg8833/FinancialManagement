import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, LegalSection, LegalList } from '../../../components/legal/LegalPage';
import { SITE_INFO } from '../../../lib/siteInfo';
import { EMAIL_FEATURE_PUBLIC } from '../../../lib/emailAccess';

// (app) 外框預設 noindex,法律頁面是公開內容,設回可收錄
export const metadata: Metadata = {
  title: '隱私權政策',
  description: '資產羅盤如何蒐集、處理與保護您的資料：本機模式資料只存在瀏覽器，雲端模式的資料範圍、保存與刪除方式。',
  robots: { index: true, follow: true },
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  const { siteName, operatorName, contactEmail, dataRegion, privacyUpdatedDate } = SITE_INFO;
  return (
    <LegalPage title="隱私權政策" updatedDate={privacyUpdatedDate}>
      <p>
        {siteName}（以下稱「本服務」）由 {operatorName}（以下稱「我們」）營運。我們依照《個人資料保護法》（以下稱「個資法」）
        說明本服務如何蒐集、處理、利用及保護您的個人資料。使用本服務即表示您已閱讀並了解本政策。
      </p>

      <LegalSection title="一、兩種使用模式">
        <LegalList items={[
          <><strong>本機模式（未登入）</strong>：您輸入的財務資料只儲存在您目前使用的瀏覽器（localStorage），不會上傳到我們的資料庫。清除瀏覽器資料或更換裝置後資料就會消失，請自行定期下載備份。</>,
          <><strong>雲端模式（以 Google 帳號登入）</strong>：您的財務資料會儲存在我們的雲端資料庫，以便跨裝置同步{EMAIL_FEATURE_PUBLIC ? '、寄送您設定的報表與提醒' : ''}。</>,
        ]} />
      </LegalSection>

      <LegalSection title="二、蒐集目的">
        <p>我們蒐集個人資料的目的如下（對應個資法特定目的：○九○ 消費者、客戶管理與服務；一三五 資（通）訊服務；一三六 資（通）訊與資料庫管理）：</p>
        <LegalList items={[
          '提供個人資產、負債、現金流、投資等記錄與試算功能',
          '雲端模式下的資料儲存與跨裝置同步',
          ...(EMAIL_FEATURE_PUBLIC ? ['依您的設定寄送資產報表、質押維持率提醒、到價提醒等電子郵件'] : []),
          '維護系統安全，例如防止濫用、限制異常的大量請求',
        ]} />
      </LegalSection>

      <LegalSection title="三、蒐集的個人資料類別">
        <LegalList items={[
          <><strong>帳號資料</strong>（雲端模式）：Google 帳號提供的姓名、電子郵件、大頭貼網址與帳號識別碼。我們<strong>不會</strong>取得或保存您的 Google 密碼，也不保存 Google 存取權杖。</>,
          <><strong>財務資料</strong>：您自行輸入的資產、負債、貸款、質押、股票持股與交易、現金流、財務目標、FIRE 設定等。這類資料屬於高度敏感資訊，請只輸入您認為必要的內容。</>,
          <><strong>技術資料</strong>：IP 位址、瀏覽器資訊、請求時間與網址（例如查詢的股票代號）。這些資料用於頻率限制與系統錯誤排查。</>,
        ]} />
      </LegalSection>

      <LegalSection title="四、利用的期間、地區、對象及方式">
        <LegalList items={[
          <><strong>期間</strong>：帳號資料與財務資料保存到您刪除帳號為止；刪除帳號後立即從資料庫刪除（備份會在服務商的備份保存期限屆滿後自動清除）。頻率限制用的 IP 計數最長保存約一天；伺服器日誌依服務商的設定保存。</>,
          <><strong>地區</strong>：資料儲存在 {dataRegion}，屬於跨境傳輸。使用雲端模式即表示您同意資料存放於上述地區。</>,
          <><strong>對象</strong>：僅限我們及以下受託處理資料的服務商，我們不會出售或出租您的個人資料。</>,
          <><strong>方式</strong>：以電子方式自動化處理，用於上述蒐集目的。</>,
        ]} />
      </LegalSection>

      <LegalSection title="五、第三方服務">
        <LegalList items={[
          <><strong>Google</strong>：提供登入驗證。</>,
          <><strong>Vercel</strong>：網站主機與伺服器運算。</>,
          <><strong>Neon</strong>：雲端資料庫（只有雲端模式會使用）。</>,
          ...(EMAIL_FEATURE_PUBLIC ? [<><strong>電子郵件寄送服務</strong>：寄送報表與提醒信，信件內容包含您的財務摘要，會經過郵件服務商並存放在您的收件匣。</>] : []),
          <><strong>Yahoo Finance、臺灣證券交易所</strong>：我們的伺服器只會向它們查詢股票代號的報價與名稱，不會傳送您的身分或持股數量。</>,
          <><strong>Sentry（錯誤監控）</strong>：網站或伺服器發生程式錯誤時，會將錯誤訊息、發生位置（程式碼行號、頁面網址）與瀏覽器版本傳給 Sentry，用來找出並修正問題。我們設定為<strong>不傳送</strong>您的財務資料、帳號資訊、Cookie 與請求內容，也不錄製畫面；瀏覽器端的錯誤經由本站轉送，Sentry 不會直接取得您的 IP 位址。</>,
          <><strong>Vercel Web Analytics（匿名使用統計）</strong>：記錄造訪的頁面路徑（不含網址參數）、來源網站、時間、粗略地區（國家、縣市）、作業系統、瀏覽器與裝置類型，用來了解哪些功能有人使用。訪客以連線資訊產生的雜湊值區分、24 小時後捨棄，不與個人或 IP 位址綁定；不使用 Cookie，也不會傳送您的財務資料或帳號資訊。</>,
          <><strong>Parqet（股票 logo 圖示）</strong>：您的瀏覽器會直接向 assets.parqet.com 下載美股持股的 logo 圖片，對方因此可以取得您的 IP 位址與所查詢的股票代號（台股不會發出這項請求）。</>,
        ]} />
      </LegalSection>

      <LegalSection title="六、Cookie 與本機儲存">
        <p>
          我們只使用必要的 Cookie：登入所需的 Cookie（維持登入狀態與防止跨站請求偽造），以及一個只記錄「用過本網站」的 Cookie（compass_visited，讓您下次開啟首頁直接進入工具、不再顯示介紹頁，不含任何個人資料，保存一年）。
          我們不使用廣告或追蹤 Cookie；匿名使用統計與錯誤監控都不使用 Cookie（見上一節）。
          本機模式的資料與部分介面偏好（例如隱私遮蔽開關）存放在瀏覽器的 localStorage。
          我們也使用 Service Worker 快取網站的靜態檔案以支援離線開啟，登出時會清除這些快取。
        </p>
      </LegalSection>

      <LegalSection title="七、您的權利">
        <p>依個資法第 3 條，您可以對自己的個人資料行使以下權利：</p>
        <LegalList items={[
          <>查詢、請求閱覽：登入後即可在網站上查看全部資料。</>,
          <>請求製給複製本：可在「<Link href="/settings" className="text-indigo-600 hover:underline">設定</Link>」頁匯出完整備份檔。</>,
          <>請求補充或更正：可直接在網站上編輯。</>,
          <>請求停止蒐集、處理、利用及請求刪除：可在「設定」頁使用「刪除帳號」功能，或寄信給我們。</>,
        ]} />
        <p>如需協助，請來信 {contactEmail}，我們會在收到請求後 30 日內回覆。</p>
        <p>您可以不提供個人資料，改用本機模式；但這樣就無法使用跨裝置同步{EMAIL_FEATURE_PUBLIC ? '與寄送報表' : ''}等功能。</p>
      </LegalSection>

      <LegalSection title="八、資料安全">
        <p>
          我們以 HTTPS 加密傳輸，資料庫存取限制在伺服器端，並依登入身分隔離每位使用者的資料。
          如果發生個人資料被竊取、洩漏、竄改或其他侵害事件，我們會在查明後以電子郵件或網站公告等適當方式通知您。
          不過，網路傳輸與電子儲存無法保證百分之百安全，請妥善保管您的 Google 帳號，並避免在公用電腦上保持登入。
        </p>
      </LegalSection>

      <LegalSection title="九、未成年人">
        <p>本服務不是為未滿 18 歲的使用者設計。未成年人請在法定代理人同意下使用。</p>
      </LegalSection>

      <LegalSection title="十、政策修訂">
        <p>本政策修訂後會公告在本頁，重大變更時會以適當方式通知您。修訂後繼續使用本服務，即表示您同意修訂後的內容。</p>
      </LegalSection>

      <LegalSection title="十一、聯絡我們">
        <p>營運者：{operatorName}<br />聯絡信箱：{contactEmail}</p>
      </LegalSection>
    </LegalPage>
  );
}
