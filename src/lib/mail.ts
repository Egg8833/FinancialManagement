import nodemailer from 'nodemailer';
import { htmlToText } from './mailFormat';
import { isEmailRecipientAllowed } from './emailAccess';

let _transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      host: process.env.EMAIL_SERVER_HOST,
      port: Number(process.env.EMAIL_SERVER_PORT) || 465,
      secure: Number(process.env.EMAIL_SERVER_PORT) === 465,
      auth: {
        user: process.env.EMAIL_SERVER_USER,
        pass: process.env.EMAIL_SERVER_PASSWORD,
      },
    });
  }
  return _transporter;
}

/**
 * 寄信。可接任何 SMTP 服務(Gmail、Resend、Postmark…),只要改環境變數:
 *   EMAIL_SERVER_HOST / PORT / USER / PASSWORD — SMTP 連線
 *   EMAIL_FROM       — 寄件地址;用交易型郵件服務時須是已驗證網域下的地址
 *   EMAIL_FROM_NAME  — 寄件人顯示名稱(選填,預設「資產羅盤」)
 *   EMAIL_REPLY_TO   — 收件人按「回覆」時的地址(選填)
 * 同時附上純文字版本:只有 HTML 的信是常見的垃圾郵件特徵。
 */
export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }) {
  // 最後一道防線:不在白名單的收件人一律不寄
  if (!isEmailRecipientAllowed(to)) throw new Error('email recipient not allowed');
  const fromName = (process.env.EMAIL_FROM_NAME || '資產羅盤').replace(/"/g, '');
  const info = await getTransporter().sendMail({
    from: `"${fromName}" <${process.env.EMAIL_FROM || process.env.EMAIL_SERVER_USER}>`,
    to,
    subject,
    html,
    text: htmlToText(html),
    ...(process.env.EMAIL_REPLY_TO ? { replyTo: process.env.EMAIL_REPLY_TO } : {}),
  });

  return info;
}
