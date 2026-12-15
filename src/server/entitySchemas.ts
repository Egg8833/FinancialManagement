import { z } from 'zod';
import { isAllowedAppStateKey } from '../lib/appStateKeys';

// 欄位長度上限:防止單筆資料塞入超大字串
const id = z.string().min(1).max(100);
const shortText = z.string().max(200);
const longText = z.string().max(2000);
const cssClass = z.string().max(200);
const dateText = z.string().max(40);

/** 通用鍵值狀態單筆 value 序列化後的上限 */
export const MAX_APP_STATE_VALUE_BYTES = 1024 * 1024;

export const assetItemSchema = z.object({
  id,
  name: shortText,
  amount: z.number(),
  currency: z.enum(['TWD', 'USD', 'JPY', 'EUR', 'CNY', 'HKD', 'GBP', 'AUD']).optional(),
  foreignAmount: z.number().finite().optional(),
  apy: z.number().finite().min(0).max(100).optional(),
  updatedAt: dateText.optional(),
});

export const assetCategorySchema = z.object({
  id,
  title: shortText,
  description: longText,
  colorClass: cssClass,
  bgClass: cssClass,
  updatedAt: dateText,
  items: z.array(assetItemSchema).max(500),
});

export const liabilityItemSchema = z.object({
  id,
  name: shortText,
  description: longText,
  amount: z.number(),
  updatedAt: dateText,
  icon: z.enum(['building', 'creditCard']),
});

const snapshotLineSchema = z.object({
  k: id,
  n: shortText,
  a: z.number(),
  g: shortText.optional(),
});
const snapshotLines = z.array(snapshotLineSchema).max(300);

/** 快照細項(見 types.ts SnapshotDetail) */
export const snapshotDetailSchema = z.object({
  as: snapshotLines,
  li: snapshotLines,
  st: snapshotLines,
  ex: snapshotLines,
  inc: z.number(),
  exp: z.number(),
});

export const assetSnapshotSchema = z.object({
  id,
  date: dateText,
  totalAssets: z.number(),
  totalLiabilities: z.number(),
  netWorth: z.number(),
  healthScore: z.number().optional(),
  liquid: z.number().optional(),
  investment: z.number().optional(),
  fixed: z.number().optional(),
  receivable: z.number().optional(),
  detail: snapshotDetailSchema.optional(),
  market: z.array(z.object({
    s: z.string().min(1).max(20),
    c: z.number().finite(),
    d: z.number().finite(),
  })).max(10).optional(),
});

// 通用鍵值狀態：id 為設定鍵名，value 為任意形狀（陣列/物件/數字/字串/布林），
// 由前端各網域自行決定實際結構，伺服器端不做結構化驗證，只驗證外層包裝。
export const appStateEntrySchema = z.object({
  id: id.refine(isAllowedAppStateKey, { message: '不支援的設定鍵名' }),
  value: z.unknown(),
}).refine(
  e => new TextEncoder().encode(JSON.stringify(e.value) ?? '').byteLength <= MAX_APP_STATE_VALUE_BYTES,
  { message: '資料量過大', path: ['value'] },
);
