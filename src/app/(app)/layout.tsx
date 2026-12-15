import type { Metadata } from 'next';
import { ClientLayout } from '../../components/ClientLayout';
import { SiteAnalytics } from '../../components/SiteAnalytics';
import { analyticsEnabled } from '../../lib/analytics';

/**
 * app 頁面在瀏覽器端產生、內容是個人資料或範例資料,不讓搜尋引擎收錄(避免被當成內容稀薄的頁面)。
 * 要收錄的只有介紹頁「/」(見 (landing)/welcome)與隱私權政策、服務條款(各頁自行設回 index)。
 * follow 保持 true,爬蟲仍可沿連結找到要收錄的頁面。
 */
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

/** app 頁面共用外框(登入狀態、資料 Provider、導覽列) */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ClientLayout>{children}</ClientLayout>
      {analyticsEnabled() && <SiteAnalytics />}
    </>
  );
}
