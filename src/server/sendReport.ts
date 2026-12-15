import type { Db } from '../db/client';
import { generateAssetReportHtml, reportSubject } from '../lib/reportEmail';
import type { UserReportResult } from './reportEngine';
import { computeDividendOutlook, type GetUpcomingDividendData } from './reportDividends';
import { dateStrInTimeZone } from '../lib/dateUtils';

export interface SendReportDeps {
  getSessionUser: () => Promise<{ id: string; email?: string | null } | null>;
  getDb: () => Db;
  computeUserReport: (db: Db, userId: string) => Promise<UserReportResult>;
  sendEmail: (msg: { to: string; subject: string; html: string }) => Promise<unknown>;
  smtpConfigured: () => boolean;
  /** 檢查並計入寄送次數;回傳 false 代表超過頻率限制 */
  consumeSendQuota: (userId: string) => Promise<boolean>;
  /** 查除息資料(報表股利區塊);省略時報表不含股利 */
  getUpcomingDividendData?: GetUpcomingDividendData;
  /** Email 白名單檢查;省略時不限制 */
  isRecipientAllowed?: (email: string) => boolean;
}

/**
 * 手動寄送資產報表。
 * 安全性:必須登入;收件人固定為登入者本人的 email;報表內容由伺服器依該使用者的雲端資料計算,
 * 不接受前端傳入的收件人或報表內容(否則任何人都能借用本站 SMTP 寄任意 HTML 給任意對象)。
 */
export async function handleSendReport(deps: SendReportDeps): Promise<Response> {
  const user = await deps.getSessionUser();
  if (!user?.id) return Response.json({ error: '請先登入' }, { status: 401 });
  if (!user.email) return Response.json({ error: '此帳號沒有 Email,無法寄送報表' }, { status: 400 });
  if (deps.isRecipientAllowed && !deps.isRecipientAllowed(user.email)) {
    return Response.json({ error: 'Email 功能目前暫停開放' }, { status: 403 });
  }
  if (!deps.smtpConfigured()) return Response.json({ error: '伺服器尚未設定 SMTP 郵件服務' }, { status: 500 });
  if (!(await deps.consumeSendQuota(user.id))) {
    return Response.json({ error: '寄送太頻繁,請稍後再試(每小時最多 3 封、每天最多 10 封)' }, { status: 429 });
  }

  try {
    const result = await deps.computeUserReport(deps.getDb(), user.id);
    const dividends = await computeDividendOutlook(result, deps.getUpcomingDividendData, dateStrInTimeZone());
    await deps.sendEmail({
      to: user.email,
      subject: reportSubject(),
      html: generateAssetReportHtml({ ...result.reportPayload, dividends }),
    });
    return Response.json({ success: true, message: `報表已寄送至 ${user.email}` });
  } catch (e: unknown) {
    // 只記錄 userId,不回傳內部錯誤細節(可能含 SMTP 帳號等資訊)
    console.error(`[send-report] user ${user.id} failed:`, e instanceof Error ? e.message : 'unknown');
    return Response.json({ error: '寄送失敗,請稍後再試' }, { status: 500 });
  }
}
