import { auth } from '../auth';
import { getDb } from '../db/client';
import { RATE_LIMITS, clientIp, createBatchedLimiter, hitRateLimit, tooManyRequests } from './rateLimit';

// 報價請求量大、上限寬鬆:同一實例內批次回報,減少每次請求都寫一次資料庫
const marketLimiter = createBatchedLimiter(
  (subject, now, amount) => hitRateLimit(getDb(), RATE_LIMITS.market, subject, now, amount),
);

/**
 * 公開市場資料 API 的頻率限制。未登入(本機模式)也能使用,所以登入者依 userId、
 * 訪客依 IP 計數。資料庫暫時無法使用時放行(只記錄),避免報價功能整個掛掉。
 * 回傳 Response 表示要直接回應 429;回傳 null 表示放行。
 */
export async function guardMarketRequest(req: Request): Promise<Response | null> {
  try {
    const session = await auth();
    const subject = session?.user?.id ? `user:${session.user.id}` : `ip:${clientIp(req)}`;
    const r = await marketLimiter(subject);
    return r.allowed ? null : tooManyRequests(r.resetAt);
  } catch (e) {
    // 只記錄第一行:drizzle 的錯誤訊息後面會附上 SQL 參數(含 IP)
    console.error('[rate-limit] market check failed:', e instanceof Error ? e.message.split('\n')[0] : 'unknown');
    return null;
  }
}
