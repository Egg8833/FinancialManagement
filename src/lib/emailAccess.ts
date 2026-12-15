/**
 * Email 功能暫時只開放給白名單收件人(資安/財務資訊考量)。
 * EMAIL_ALLOWED_RECIPIENTS:以逗號分隔的 email 清單;未設定 = 全部關閉。
 */
export function allowedEmailRecipients(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set(
    (env.EMAIL_ALLOWED_RECIPIENTS ?? '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isEmailRecipientAllowed(email: string | null | undefined, env?: Record<string, string | undefined>): boolean {
  if (!email) return false;
  return allowedEmailRecipients(env).has(email.trim().toLowerCase());
}
