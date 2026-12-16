/** 台股代號/中文名稱搜尋(新增持股時打「台積」就能選 2330) */

export type StockNameHit = { code: string; name: string };

/** 搜尋字串的上限;超過多半不是在找股票 */
export const MAX_QUERY_LENGTH = 20;

/**
 * 依代號開頭 > 名稱開頭 > 名稱包含 排序,同一級名稱短的優先(「台積電」排在「台積電 ADR」前)。
 * 不分大小寫;空字串回傳空陣列。
 */
export function searchNameMap(map: Map<string, string>, query: string, limit = 8): StockNameHit[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const scored: { hit: StockNameHit; rank: number }[] = [];
  for (const [code, name] of map) {
    const n = name.toUpperCase();
    const rank = code.startsWith(q) ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : -1;
    if (rank >= 0) scored.push({ hit: { code, name }, rank });
  }
  scored.sort((a, b) => a.rank - b.rank || a.hit.name.length - b.hit.name.length || a.hit.code.localeCompare(b.hit.code));
  return scored.slice(0, limit).map(s => s.hit);
}

/** 輸入是否含中文(含中文就一定不是代號,要用名稱搜尋) */
export const hasCjk = (s: string): boolean => /[㐀-鿿]/.test(s);
