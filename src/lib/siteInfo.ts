/**
 * 網站營運資訊:隱私權政策、服務條款、頁尾都從這裡讀取。
 * 正式公開前請把「請填寫」的欄位改成真實資訊(個資法要求揭露蒐集者名稱與聯絡方式)。
 */
export const SITE_INFO = {
  siteName: '資產羅盤',
  siteNameEn: 'Compass',
  /** 營運者名稱(個人姓名或公司名稱) */
  operatorName: process.env.NEXT_PUBLIC_OPERATOR_NAME || '個人開發者（自主開發）',
  /** 個資與客服聯絡信箱 */
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contact@shohao.com',
  /** 出品的工具站(頁尾「咻好工具站出品」) */
  publisherName: '咻好工具站',
  publisherUrl: 'https://shohao.com/zh-tw/',
  /** 隱私權政策/服務條款生效日 */
  effectiveDate: '2026 年 12 月 8 日',
  /** 隱私權政策最後修改日(聯絡信箱改為 contact@shohao.com) */
  privacyUpdatedDate: '2026 年 12 月 15 日',
  /** 雲端資料存放地區(Neon 資料庫 + Vercel 伺服器) */
  dataRegion: '美國東部（Neon 資料庫 us-east-1、Vercel 伺服器）',
  /** 合意管轄法院 */
  court: '臺灣臺北地方法院',
} as const;

/** 網站描述:搜尋結果、分享預覽(OpenGraph)、結構化資料共用,強調本機優先 */
export const SITE_DESCRIPTION =
  '免註冊、資料只存在你的裝置。把資產、負債、每月收支與台美股持倉記在一起，自動算出淨資產走勢與財務健康分數。';

/** 「2026 年 12 月 8 日」→「2026-12-08」(sitemap 的 lastModified 用);格式不符回傳 undefined */
export function zhDateToISO(text: string): string | undefined {
  const m = text.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日$/);
  if (!m) return undefined;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

/** 頁尾與各頁共用的免責聲明 */
export const INVESTMENT_DISCLAIMER =
  '本站內容僅供個人記帳與財務試算參考，不構成任何投資建議或要約；投資有風險，請自行判斷並承擔損益。';

export const QUOTE_SOURCE_NOTICE =
  '報價資料來源：Yahoo Finance、臺灣證券交易所，可能延遲或有誤，實際價格以券商／交易所為準。';

/** 網站正式網址(sitemap、分享預覽、canonical 用)。只在伺服器端呼叫並傳入 process.env */
export function resolveSiteUrl(env: Record<string, string | undefined>): string {
  // VERCEL_PROJECT_PRODUCTION_URL 由 Vercel 自動提供(不含 https://);有自訂網域時為自訂網域
  const url = env.NEXT_PUBLIC_SITE_URL
    || (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`)
    || 'http://localhost:3000';
  return url.replace(/\/+$/, '');
}
