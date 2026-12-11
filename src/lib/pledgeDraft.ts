import type { PledgeItem, StockItem } from '../types';
import type { PledgeToolInput } from './pledgeTool';
import { platformOf } from './stockPortfolio';
import { LOT_SIZE } from './stockUtils';
import { isValidSymbol } from './symbolValidation';

/**
 * 公開試算頁 → 主站的交接資料。只放在 sessionStorage(關閉分頁即消失,不上傳),
 * 使用者在主站確認後才寫入資產資料。
 */
export type PledgeDraft = PledgeToolInput;

const STORAGE_KEY = 'compass-pledge-draft';

const isPositive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

function isDraft(v: unknown): v is PledgeDraft {
  const d = v as Partial<PledgeDraft> | null;
  return !!d && isPositive(d.borrow) && (d.ratePct === 0 || isPositive(d.ratePct))
    && Array.isArray(d.holdings) && d.holdings.length > 0
    && d.holdings.every(h => typeof h?.symbol === 'string' && isValidSymbol(h.symbol)
      && Number.isInteger(h.lots) && isPositive(h.lots) && isPositive(h.price));
}

export function parsePledgeDraft(raw: string | null): PledgeDraft | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isDraft(value) ? value : null;
  } catch {
    return null;
  }
}

/** 存下試算結果;瀏覽器不允許儲存時回傳 false */
export function savePledgeDraft(draft: PledgeDraft): boolean {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function loadPledgeDraft(): PledgeDraft | null {
  try {
    return parsePledgeDraft(sessionStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function clearPledgeDraft() {
  try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* 無法存取時本來就沒有資料 */ }
}

/** 借款與持股的平台名稱必須一致,主站才算得出維持率 */
export function draftPledgeItem(draft: PledgeDraft, platform: string, id: string): PledgeItem {
  return {
    id, name: '股票質押借款', protocol: platformOf({ platform }),
    amount: draft.borrow, value: draft.borrow, apy: draft.ratePct,
  };
}

/** 把擔保品併入持股:同代號、同券商已存在時增加擔保股數(持股不足才補足),否則新增。成本以試算時的股價暫代 */
export function mergeDraftHoldings(
  prev: StockItem[], draft: PledgeDraft, platform: string, genId: () => string,
): StockItem[] {
  const name = platformOf({ platform });
  const next = [...prev];
  for (const h of draft.holdings) {
    const pledged = h.lots * LOT_SIZE;
    const i = next.findIndex(s => s.symbol === h.symbol && platformOf(s) === name);
    if (i < 0) {
      next.push({ id: genId(), symbol: h.symbol, platform: name, shares: pledged, avgCost: pledged * h.price, collateralShares: pledged });
      continue;
    }
    const item = next[i];
    const collateralShares = (item.collateralShares ?? 0) + pledged;
    const shares = Math.max(item.shares, collateralShares);
    next[i] = { ...item, shares, avgCost: item.avgCost + (shares - item.shares) * h.price, collateralShares };
  }
  return next;
}
