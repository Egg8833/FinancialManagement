import { lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { rateLimits } from '../db/schema';
import { ApiError } from './apiHelpers';

export type RateLimitRule = {
  /** 規則名稱,會成為 key 前綴 */
  name: string;
  /** 時間窗內允許的次數 */
  limit: number;
  /** 時間窗長度(毫秒) */
  windowMs: number;
};

export type RateLimitResult = { allowed: boolean; remaining: number; resetAt: Date };

/** 各端點的頻率限制設定 */
export const RATE_LIMITS = {
  /** 公開的市場資料 API(報價/歷史/配息/中文名稱),依使用者或 IP */
  market: { name: 'market', limit: 300, windowMs: 5 * 60_000 },
  /** 手動寄送報表:每小時 3 封 */
  reportHourly: { name: 'report-h', limit: 3, windowMs: 60 * 60_000 },
  /** 手動寄送報表:每天 10 封 */
  reportDaily: { name: 'report-d', limit: 10, windowMs: 24 * 60 * 60_000 },
  /** 使用者資料寫入(新增/修改/刪除/整批替換) */
  userWrite: { name: 'write', limit: 600, windowMs: 5 * 60_000 },
} satisfies Record<string, RateLimitRule>;

/**
 * 固定時間窗計數器,以單一 upsert 原子完成「過期就歸零、否則 +1」,
 * 多個 serverless 實例共用同一份計數。
 */
export async function hitRateLimit(db: Db, rule: RateLimitRule, subject: string, now = new Date()): Promise<RateLimitResult> {
  const key = `${rule.name}:${subject}`;
  const resetAt = new Date(now.getTime() + rule.windowMs);
  const [row] = await db.insert(rateLimits)
    .values({ key, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= ${now.toISOString()}::timestamptz THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= ${now.toISOString()}::timestamptz THEN excluded.reset_at ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
  return { allowed: row.count <= rule.limit, remaining: Math.max(0, rule.limit - row.count), resetAt: row.resetAt };
}

/**
 * 使用者資料寫入的頻率限制,給 entityHandlers 的 beforeWrite 使用。
 * 計數本身失敗(例如 migration 尚未套用、資料庫暫時異常)時放行,避免使用者完全無法存檔。
 */
export async function limitUserWrite(db: Db, userId: string): Promise<void> {
  let r: RateLimitResult;
  try {
    r = await hitRateLimit(db, RATE_LIMITS.userWrite, userId);
  } catch (e) {
    // 只記錄第一行:drizzle 的錯誤訊息後面會附上 SQL 參數
    console.error('[rate-limit] write check failed:', e instanceof Error ? e.message.split('\n')[0] : 'unknown');
    return;
  }
  if (!r.allowed) throw new ApiError(429, 'rate_limited', '操作太頻繁,請稍後再試');
}

/** 刪除已過期的計數(由每日排程呼叫) */
export async function purgeExpiredRateLimits(db: Db, now = new Date()): Promise<void> {
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
}

/**
 * 取得用戶端 IP。Vercel 會覆寫 x-real-ip / x-forwarded-for,用戶端無法偽造;
 * 其他部署環境請確認反向代理有正確設定這兩個標頭。
 */
export function clientIp(req: Request): string {
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const fwd = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return fwd || 'unknown';
}

export function tooManyRequests(resetAt?: Date): Response {
  const retryAfter = resetAt ? Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000)) : 60;
  return Response.json(
    { error: '請求太頻繁,請稍後再試' },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  );
}
