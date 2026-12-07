import { snapshots } from '../../../../db/schema';
import { getDb } from '../../../../db/client';
import { createEntityStore } from '../../../../server/entityStore';
import { createCollectionHandlers } from '../../../../server/entityHandlers';
import { requireUserId } from '../../../../server/apiHelpers';
import { limitUserWrite } from '../../../../server/rateLimit';
import { summarizeSnapshot, preserveSnapshotDetail } from '../../../../server/snapshotSummary';
import { assetSnapshotSchema } from '../../../../server/entitySchemas';

const handlers = createCollectionHandlers({
  store: createEntityStore(snapshots), schema: assetSnapshotSchema, getDb, getUserId: requireUserId, beforeWrite: limitUserWrite,
  summarize: summarizeSnapshot, preserve: preserveSnapshotDetail,
});
export const { GET, POST, PUT } = handlers;
