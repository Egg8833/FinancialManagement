import type { Metadata } from 'next';

// 頁面本身是 client component(不能匯出 metadata),由這層 server layout 提供分頁標題
export const metadata: Metadata = { title: '收支管理' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
