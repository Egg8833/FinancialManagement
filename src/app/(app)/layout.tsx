import { ClientLayout } from '../../components/ClientLayout';

/** app 頁面共用外框(登入狀態、資料 Provider、導覽列) */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ClientLayout>{children}</ClientLayout>;
}
