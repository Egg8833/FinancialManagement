'use client';

import { useMemo } from 'react';
import { LineChart } from 'lucide-react';
import { useSettingsContext } from '../../context/SettingsContext';
import type { FinancialGoal } from '../../types';
import type { AssetCategory } from '../../types';
import { getLinkedItemIds, getLinkedStockIds } from '../../lib/goalUtils';
import { useStockContext } from '../../context/StockContext';
import { positionTWD } from '../../lib/stockCalc';
import type { StockItem } from '../../types';
import { formatMoney, MASK } from '../../lib/moneyFormat';

export type Links = { assetIds: string[]; stockIds: string[] };

/** 連結資產與持股的勾選清單(新增與編輯共用) */
export function LinkPicker({
  assets, stocks, stockValues, goals, excludeGoalId, links, onChange, showValues, className = '',
}: {
  assets: AssetCategory[];
  stocks: StockItem[];
  stockValues: Record<string, number>;
  goals: FinancialGoal[];
  excludeGoalId?: string;
  links: Links;
  onChange: (l: Links) => void;
  showValues: boolean;
  className?: string;
}) {
  const takenAssets = getLinkedItemIds(goals, excludeGoalId);
  const takenStocks = getLinkedStockIds(goals, excludeGoalId);
  const owner = (pred: (g: FinancialGoal) => boolean) =>
    goals.find(g => g.id !== excludeGoalId && pred(g))?.name;

  const toggle = (key: keyof Links, id: string, on: boolean) =>
    onChange({ ...links, [key]: on ? [...links[key], id] : links[key].filter(x => x !== id) });

  const row = (opts: { id: string; name: React.ReactNode; amount: number; taken: boolean; takenBy?: string; checked: boolean; onToggle: (on: boolean) => void }) => (
    <label
      key={opts.id}
      className={`flex items-center gap-2 px-3 py-1.5 text-sm border-b border-gray-50 last:border-0 ${opts.taken ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer hover:bg-gray-50'}`}
    >
      <input type="checkbox" checked={opts.checked} disabled={opts.taken} onChange={e => opts.onToggle(e.target.checked)} className="rounded" />
      <span className="flex-1 truncate">{opts.name}</span>
      <span className="text-xs text-gray-400 shrink-0">
        {opts.takenBy ? `已連結：${opts.takenBy}` : showValues ? formatMoney(opts.amount) : MASK}
      </span>
    </label>
  );

  return (
    <div className={`border border-gray-200 rounded-lg overflow-hidden max-h-56 overflow-y-auto bg-white ${className}`}>
      {assets.map(cat => (
        <div key={cat.id}>
          <p className="text-xs font-bold text-gray-500 px-3 py-1.5 bg-gray-50 border-b border-gray-100">{cat.title}</p>
          {cat.items.map(item => row({
            id: item.id,
            name: item.name,
            amount: item.amount,
            taken: takenAssets.has(item.id),
            takenBy: takenAssets.has(item.id) ? owner(g => !!g.linkedAssetItemIds?.includes(item.id)) : undefined,
            checked: links.assetIds.includes(item.id),
            onToggle: on => toggle('assetIds', item.id, on),
          }))}
        </div>
      ))}
      {stocks.length > 0 && (
        <div>
          <p className="flex items-center gap-1 text-xs font-bold text-gray-500 px-3 py-1.5 bg-gray-50 border-b border-gray-100">
            <LineChart className="w-3 h-3" />股票持股（以即時市值計算）
          </p>
          {stocks.map(st => row({
            id: st.id,
            name: <>{st.symbol}{st.platform ? <span className="text-xs text-gray-400"> · {st.platform}</span> : null}</>,
            amount: stockValues[st.id] ?? 0,
            taken: takenStocks.has(st.id),
            takenBy: takenStocks.has(st.id) ? owner(g => !!g.linkedStockIds?.includes(st.id)) : undefined,
            checked: links.stockIds.includes(st.id),
            onToggle: on => toggle('stockIds', st.id, on),
          }))}
        </div>
      )}
    </div>
  );
}

/** 持股 id → 市值(TWD) */
export function useStockValues(): { stocks: StockItem[]; stockValues: Record<string, number> } {
  const { stockItems, stockQuotes } = useStockContext();
  const { usdToTwd } = useSettingsContext();
  const stockValues = useMemo(() => {
    const out: Record<string, number> = {};
    for (const it of stockItems) out[it.id] = positionTWD(it, stockQuotes[it.symbol], usdToTwd).valueTWD;
    return out;
  }, [stockItems, stockQuotes, usdToTwd]);
  return { stocks: stockItems, stockValues };
}
