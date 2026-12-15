export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { getDb } from '../../../../db/client';
import { computeUserReport, prefetchAllQuotes } from '../../../../server/reportEngine';
import { sendEmail } from '../../../../lib/mail';
import { isEmailRecipientAllowed } from '../../../../lib/emailAccess';
import { runDailyCheck } from '../../../../server/dailyCheck';
import { isAuthorizedCron } from '../../../../server/cronAuth';
import { purgeExpiredRateLimits } from '../../../../server/rateLimit';
import { getUpcomingDividendData } from '../../../../server/upcomingDividendSource';

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'not_configured' }, { status: 500 });
  }
  if (!isAuthorizedCron(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const summary = await runDailyCheck({
    getDb, computeUserReport, sendEmail, prefetchQuotes: prefetchAllQuotes, getUpcomingDividendData,
    isRecipientAllowed: (email) => isEmailRecipientAllowed(email),
  });
  try {
    await purgeExpiredRateLimits(getDb());
  } catch (e) {
    console.error('[cron] purge rate limits failed:', e instanceof Error ? e.message : 'unknown');
  }
  return NextResponse.json(summary);
}
