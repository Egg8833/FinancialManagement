import { liabilities } from '../../../../../db/schema';
import { getDb } from '../../../../../db/client';
import { createEntityStore } from '../../../../../server/entityStore';
import { createItemHandlers } from '../../../../../server/entityHandlers';
import { requireUserId } from '../../../../../server/apiHelpers';
import { limitUserWrite } from '../../../../../server/rateLimit';
import { liabilityItemSchema } from '../../../../../server/entitySchemas';

const handlers = createItemHandlers({
  store: createEntityStore(liabilities), schema: liabilityItemSchema, getDb, getUserId: requireUserId, beforeWrite: limitUserWrite,
});
export const { PATCH, DELETE } = handlers;
