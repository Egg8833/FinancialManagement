import { getDb } from '../../../../db/client';
import { requireUserId } from '../../../../server/apiHelpers';
import { createDeleteAccountHandler } from '../../../../server/deleteAccount';

export const DELETE = createDeleteAccountHandler({ getDb, getUserId: requireUserId });
