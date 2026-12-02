import type { AnnualEntry, DividendRecord } from '../types';

/** 由股利紀錄自動產生的「股利收入」(一次性收入的格式,唯讀) */
export type AutoDividendEntry = AnnualEntry & { auto: true; symbol: string };

export const isAutoEntry = (e: AnnualEntry): e is AutoDividendEntry => (e as Partial<AutoDividendEntry>).auto === true;

/**
 * 現金股利 → 收支的一次性收入(月份依除息日)。
 * 某個月若已手動記了「股利收入」,該月不自動加入,避免重複計算。
 */
export function autoDividendEntries(
  records: DividendRecord[], usdToTwd: number, manual: AnnualEntry[],
): AutoDividendEntry[] {
  const manualMonths = new Set(
    manual.filter(e => e.category === 'dividend').map(e => `${e.year}-${e.month}`),
  );
  return records
    .filter(r => r.type !== 'stock' && r.dividendPerShare > 0 && r.shares > 0)
    .map(r => {
      const year = Number(r.date.slice(0, 4));
      const month = Number(r.date.slice(5, 7));
      return {
        id: `auto-div-${r.id}`,
        year, month,
        name: `${r.symbol.replace(/\.TWO?$/, '')} 股利`,
        amount: Math.round(r.dividendPerShare * r.shares * (r.currency === 'USD' ? usdToTwd : 1)),
        category: 'dividend' as const,
        auto: true as const,
        symbol: r.symbol,
      };
    })
    .filter(e => e.amount > 0 && !manualMonths.has(`${e.year}-${e.month}`));
}

/** 手動一次性項目 + 自動股利收入 */
export function withDividendIncome(entries: AnnualEntry[], records: DividendRecord[], usdToTwd: number): AnnualEntry[] {
  return [...entries, ...autoDividendEntries(records, usdToTwd, entries)];
}
