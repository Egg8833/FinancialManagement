export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { getDb } from '../../../../db/client';
import { computeUserSnapshot, prefetchAllQuotes } from '../../../../server/reportEngine';
import { runDailySnapshot } from '../../../../server/dailySnapshot';
import { isAuthorizedCron } from '../../../../server/cronAuth';

/**
 * 每日自動記錄資產快照(登入使用者)。由 Vercel Cron 於台股收盤後呼叫,見 vercel.json。
 * 當天已有快照(使用者打開網頁時自動記錄或手動記錄)者略過,不覆蓋。
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'not_configured' }, { status: 500 });
  }
  if (!isAuthorizedCron(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const summary = await runDailySnapshot({ getDb, computeUserSnapshot, prefetchQuotes: prefetchAllQuotes });
  return NextResponse.json(summary);
}
