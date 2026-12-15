export const maxDuration = 30;

import { auth } from '../../../../auth';
import { getDb } from '../../../../db/client';
import { computeUserReport } from '../../../../server/reportEngine';
import { sendEmail } from '../../../../lib/mail';
import { isEmailRecipientAllowed } from '../../../../lib/emailAccess';
import { handleSendReport } from '../../../../server/sendReport';
import { RATE_LIMITS, hitRateLimit } from '../../../../server/rateLimit';
import { getUpcomingDividendData } from '../../../../server/upcomingDividendSource';

export const POST = () => handleSendReport({
  getSessionUser: async () => {
    const session = await auth();
    return session?.user?.id ? { id: session.user.id, email: session.user.email } : null;
  },
  getDb,
  computeUserReport,
  getUpcomingDividendData,
  sendEmail,
  isRecipientAllowed: (email) => isEmailRecipientAllowed(email),
  smtpConfigured: () => !!(process.env.EMAIL_SERVER_HOST && process.env.EMAIL_SERVER_USER),
  consumeSendQuota: async (userId) => {
    const db = getDb();
    const hourly = await hitRateLimit(db, RATE_LIMITS.reportHourly, userId);
    if (!hourly.allowed) return false;
    const daily = await hitRateLimit(db, RATE_LIMITS.reportDaily, userId);
    return daily.allowed;
  },
});
