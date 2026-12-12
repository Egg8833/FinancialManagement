"use client";

import dynamic from 'next/dynamic';

/**
 * 預設關閉的大型對話框:打開時才下載(匯入含 Excel/CSV 解析、寄送報表),不放進每頁的首屏程式。
 */
export const ImportModal = dynamic(() => import('./ImportModal').then(m => ({ default: m.ImportModal })), { ssr: false });
export const EmailReportSender = dynamic(
  () => import('./EmailReportSender').then(m => ({ default: m.EmailReportSender })),
  { ssr: false },
);
