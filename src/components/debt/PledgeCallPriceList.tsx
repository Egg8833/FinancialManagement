import { PLEDGE_CALL_RATIO, type PledgeCallPrices } from '../../lib/pledgeCalc';

/** 每股價格不屬於個人資產數字,隱藏金額時照常顯示(見 moneyFormat) */
const price = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2, useGrouping: false });

/** 擔保品再跌多少會被追繳,以及各檔對應的股價 */
export function PledgeCallPriceList({ data, names }: { data: PledgeCallPrices; names: Record<string, string | undefined> }) {
  const single = data.holdings.length === 1;
  return (
    <section aria-label="追繳價" className="mb-5 text-sm text-gray-700">
      <p>
        {single ? '股價' : '擔保品一起'}再跌 <b className="tabular-nums">{data.dropPct.toFixed(1)}%</b>，維持率會碰到追繳線 {PLEDGE_CALL_RATIO}%。
      </p>
      <table className="mt-2 w-full tabular-nums">
        <thead>
          <tr className="text-xs text-gray-500 border-b border-gray-100">
            <th className="py-1.5 text-left font-medium">擔保品</th>
            <th className="py-1.5 text-right font-medium">現價</th>
            <th className="py-1.5 text-right font-medium">追繳價</th>
          </tr>
        </thead>
        <tbody>
          {data.holdings.map(h => (
            <tr key={h.symbol} className="border-b border-gray-50 last:border-0">
              <td className="py-1.5">{names[h.symbol] || h.symbol.replace(/\.TWO?$/, '')}</td>
              <td className="py-1.5 text-right">{price(h.price)}</td>
              <td className="py-1.5 text-right font-bold">{price(h.callPrice)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
