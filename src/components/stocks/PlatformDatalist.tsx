"use client";

import { useMemo } from 'react';
import { useLoanContext } from '../../context/LoanContext';
import { useStockContext } from '../../context/StockContext';
import { isBorrow } from '../../lib/stakingType';

export const PLATFORM_DATALIST_ID = 'stock-platform-options';

const COMMON_BROKERS = ['元大', '凱基', '富邦', '國泰', '永豐', '群益', '統一', '玉山', '中信', '複委託'];

/**
 * 「平台」欄位的建議清單：已使用過的平台、質押借款的平台優先，再加上常見券商，
 * 讓使用者點選即可帶入，避免「元大」「元大證券」這類打法不一致導致擔保品對不上。
 */
export function PlatformDatalist() {
  const { stockItems } = useStockContext();
  const { stakingItems } = useLoanContext();
  const options = useMemo(() => {
    const pledge = stakingItems
      .filter(i => isBorrow(i))
      .map(i => i.protocol?.trim())
      .filter((p): p is string => !!p);
    const used = stockItems.map(i => i.platform?.trim()).filter((p): p is string => !!p);
    return Array.from(new Set([...pledge, ...used, ...COMMON_BROKERS]));
  }, [stockItems, stakingItems]);

  return (
    <datalist id={PLATFORM_DATALIST_ID}>
      {options.map(p => <option key={p} value={p} />)}
    </datalist>
  );
}
