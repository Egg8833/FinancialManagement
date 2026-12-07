import type {
  AssetCategory, AssetSnapshot, CashFlowItem, LiabilityItem, SnapshotDetail, SnapshotLine, StockItem, StockQuote,
} from '../types';

export type { SnapshotDetail, SnapshotLine };
import { positionTWD } from './stockCalc';

const MAX_LINES = 300;
const round = (n: number) => Math.round(n);

export function buildSnapshotDetail(params: {
  combinedAssets: AssetCategory[];
  combinedLiabilities: LiabilityItem[];
  stocks: StockItem[];
  quotes: Record<string, StockQuote>;
  usdToTwd: number;
  expenseItems: CashFlowItem[];
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
}): SnapshotDetail {
  const as = params.combinedAssets.flatMap(cat =>
    cat.items.map(i => ({ k: i.id, n: i.name, a: round(i.amount), g: cat.title })));
  const li = params.combinedLiabilities.map(l => ({ k: l.id, n: l.name, a: round(l.amount) }));
  const st = params.stocks
    .filter(s => s.shares > 0)
    .map(s => ({
      k: s.id,
      n: s.symbol.replace(/\.TWO?$/, ''),
      a: round(positionTWD(s, params.quotes[s.symbol], params.usdToTwd).valueTWD),
      g: s.platform || undefined,
    }));
  const ex = params.expenseItems.map(e => ({ k: e.id, n: e.name, a: round(e.amount), g: e.customCategory || undefined }));
  return {
    as: as.slice(0, MAX_LINES),
    li: li.slice(0, MAX_LINES),
    st: st.slice(0, MAX_LINES),
    ex: ex.slice(0, MAX_LINES),
    inc: round(params.totalMonthlyIncome),
    exp: round(params.totalMonthlyExpense),
  };
}

export type DiffRow = {
  key: string;
  name: string;
  group?: string;
  now: number;
  before: number | null;
  delta: number;
  status: 'new' | 'removed' | 'up' | 'down' | 'same';
};

/**
 * 個股明細依代號合併:同一檔股票分在多個證券戶或多筆買進時,只顯示一列(市值加總),
 * 群組標籤列出所在證券戶。只影響顯示,儲存的快照仍保留每一筆持股。
 */
export function mergeStockLines(lines: SnapshotLine[]): SnapshotLine[] {
  const bySymbol = new Map<string, { a: number; platforms: Set<string>; count: number }>();
  for (const l of lines) {
    const m = bySymbol.get(l.n) ?? { a: 0, platforms: new Set<string>(), count: 0 };
    m.a += l.a;
    m.count++;
    if (l.g) m.platforms.add(l.g);
    bySymbol.set(l.n, m);
  }
  return [...bySymbol.entries()].map(([n, m]) => {
    const platforms = [...m.platforms];
    const g = platforms.length > 1 ? platforms.join('、')
      : platforms.length === 1 ? (m.count > 1 ? `${platforms[0]}・${m.count} 筆` : platforms[0])
      : m.count > 1 ? `${m.count} 筆` : undefined;
    return { k: `sym:${n}`, n, a: m.a, ...(g ? { g } : {}) };
  });
}

/** 比對兩次快照的同一組細項;prev 為 undefined 時全部視為「無前次資料」(delta 0) */
export function diffLines(cur: SnapshotLine[], prev: SnapshotLine[] | undefined): DiffRow[] {
  if (!prev) {
    return cur.map(l => ({ key: l.k, name: l.n, group: l.g, now: l.a, before: null, delta: 0, status: 'same' as const }))
      .sort((a, b) => b.now - a.now);
  }
  const before = new Map(prev.map(l => [l.k, l]));
  const rows: DiffRow[] = cur.map(l => {
    const p = before.get(l.k);
    before.delete(l.k);
    if (!p) return { key: l.k, name: l.n, group: l.g, now: l.a, before: null, delta: l.a, status: 'new' as const };
    const delta = l.a - p.a;
    return { key: l.k, name: l.n, group: l.g, now: l.a, before: p.a, delta, status: delta > 0 ? 'up' as const : delta < 0 ? 'down' as const : 'same' as const };
  });
  for (const p of before.values()) {
    rows.push({ key: p.k, name: p.n, group: p.g, now: 0, before: p.a, delta: -p.a, status: 'removed' });
  }
  // 有變動的排前面(變動金額大到小),沒變動的依金額大到小
  return rows.sort((a, b) => {
    const am = Math.abs(a.delta), bm = Math.abs(b.delta);
    if (am !== bm) return bm - am;
    return b.now - a.now;
  });
}

export const CATEGORY_FIELDS = [
  { key: 'liquid', label: '流動資金' },
  { key: 'investment', label: '投資' },
  { key: 'fixed', label: '固定資產' },
  { key: 'receivable', label: '應收款' },
] as const;

/** 舊快照(沒有細項)也有的四大類金額變化 */
export function diffCategories(cur: AssetSnapshot, prev: AssetSnapshot | undefined): DiffRow[] {
  return CATEGORY_FIELDS
    .filter(f => typeof cur[f.key] === 'number')
    .map(f => {
      const now = cur[f.key] ?? 0;
      const b = prev?.[f.key];
      const delta = typeof b === 'number' ? now - b : 0;
      return {
        key: f.key, name: f.label, now, before: typeof b === 'number' ? b : null, delta,
        status: typeof b !== 'number' ? 'same' as const : delta > 0 ? 'up' as const : delta < 0 ? 'down' as const : 'same' as const,
      };
    });
}

/** 依日期找前一筆快照 */
export function previousSnapshot(snapshots: AssetSnapshot[], snap: AssetSnapshot): AssetSnapshot | undefined {
  let best: AssetSnapshot | undefined;
  for (const s of snapshots) {
    if (s.date < snap.date && (!best || s.date > best.date)) best = s;
  }
  return best;
}
