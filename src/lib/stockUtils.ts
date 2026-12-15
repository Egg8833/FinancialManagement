export type Market = '台股' | '美股' | '其他';

export const LOT_SIZE = 1000;

export function sharesToUnit(shares: number, market: Market): { value: number; unit: string } {
  if (market === '台股') return { value: shares / LOT_SIZE, unit: '張' };
  return { value: shares, unit: '股' };
}

export function unitToShares(lots: number, market: Market): number {
  return market === '台股' ? lots * LOT_SIZE : lots;
}

/**
 * 擔保品可設定的最大數量（顯示單位）：台股只能整張質押，持有 1,500 股最多 1 張；美股以股計。
 */
export function maxCollateralUnits(heldShares: number, market: Market): number {
  const held = Math.max(0, heldShares || 0);
  return market === '台股' ? Math.floor(held / LOT_SIZE) : held;
}

/**
 * 把擔保股數修正為合法值：不超過持股、不為負，台股無條件捨去到整張（1,000 股）。
 * 例：台股持有 2,500 股、要求 3,000 股 → 2,000 股；要求 500 股 → 0。
 */
export function normalizeCollateralShares(requestedShares: number, heldShares: number, market: Market): number {
  const capped = Math.max(0, Math.min(requestedShares || 0, heldShares || 0));
  return market === '台股' ? Math.floor(capped / LOT_SIZE) * LOT_SIZE : capped;
}

export function getMarket(symbol: string): Market {
  if (symbol.endsWith('.TW') || symbol.endsWith('.TWO')) return '台股';
  return '美股';
}

/** 股票 logo 圖示網址。圖示來源沒有台股,回傳 null 直接用文字圖示,不白發請求也不把代號送給第三方 */
export function stockLogoUrl(symbol: string): string | null {
  if (getMarket(symbol) === '台股') return null;
  return `https://assets.parqet.com/logos/symbol/${encodeURIComponent(symbol)}?variant=light`;
}

export function toSymbol(raw: string, market: Market): string {
  const upper = raw.trim().toUpperCase();
  if (market === '台股' && upper && !upper.includes('.')) return upper + '.TW';
  return upper;
}

export const MARKET_GRADIENT: Record<Market, string> = {
  '台股': 'from-emerald-400 to-emerald-600',
  '美股': 'from-blue-400 to-blue-600',
  '其他': 'from-orange-400 to-orange-500',
};

export const MARKET_BADGE: Record<Market, string> = {
  '台股': 'bg-emerald-100 text-emerald-700',
  '美股': 'bg-blue-100 text-blue-700',
  '其他': 'bg-orange-100 text-orange-700',
};
