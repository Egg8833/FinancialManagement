import { perShareText } from '../../lib/moneyFormat';
import { BellRing } from 'lucide-react';
import type { StockItem, StockQuote } from '../../types';

/** 持股觸及目標價/停損價時的提醒橫幅 */
export function PriceAlertBanner({ alertHits, stockQuotes }: {
  alertHits: { item: StockItem; hit: 'above' | 'below' }[];
  stockQuotes: Record<string, StockQuote>;
}) {
  if (alertHits.length === 0) return null;
  return (
    <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-6">
      <BellRing className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
      <div className="text-sm">
        <p className="font-bold text-amber-800">到價提醒</p>
        <ul className="text-xs text-amber-700 mt-1 space-y-0.5">
          {alertHits.map(({ item, hit }) => {
            const q = stockQuotes[item.symbol];
            return (
              <li key={item.id}>
                {item.symbol}{item.platform ? `（${item.platform}）` : ''} 現價 {q && perShareText(q.price)}，
                {hit === 'above' ? `已達目標價 ${item.alertAbove}` : `已跌破停損價 ${item.alertBelow}`}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
