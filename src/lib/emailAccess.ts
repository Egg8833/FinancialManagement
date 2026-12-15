/**
 * Email 功能暫時只開放給白名單收件人(資安/財務資訊考量)。
 * EMAIL_ALLOWED_RECIPIENTS:以逗號分隔的 email 清單;未設定 = 全部關閉。
 */
/** 是否對一般使用者公開 Email 功能(影響隱私權政策等公開說明);重新開放時改為 true */
export const EMAIL_FEATURE_PUBLIC = false;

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
