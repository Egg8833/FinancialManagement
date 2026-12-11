"use client";

import { useCallback, useRef } from 'react';
import { useStockContext } from '../context/StockContext';
import { useToast } from '../context/ToastContext';
import { removeById, restoreInto } from '../lib/undo';
import { getMarket } from '../lib/stockUtils';
import {
  splitForSell, realizedProfit, applyBuy, isUSDPosition, formatQty, type SellInput, type BuyInput,
} from '../lib/stockCalc';
import type { StockItem, SoldStockItem } from '../types';
import { localNoonIso } from '../lib/dateUtils';
import { useMoneyFormat } from './useMoneyFormat';

/**
 * 股票頁的持股操作:新增、移到歷史、賣出、加碼、更新、還原、永久刪除。
 * 持倉列(StockRow)是 memo 元件,handler 透過 ref 讀最新持股/報價以保持穩定參考。
 */
export function useStockActions() {
  const { stockItems, setStockItems, stockQuotes, soldStocks, setSoldStocks } = useStockContext();
  const { toast, undoToast } = useToast();
  const f = useMoneyFormat();

  const latest = useRef({ stockItems, stockQuotes, soldStocks });
  latest.current = { stockItems, stockQuotes, soldStocks };

  const add = useCallback((item: StockItem) => {
    setStockItems(prev => [...prev, item]);
  }, [setStockItems]);

  // 刪除 = 移到「歷史持有」;可在 toast 按「復原」放回原位置
  const remove = useCallback((id: string, symbol: string) => {
    const { removed: item, index } = removeById(latest.current.stockItems, id);
    if (!item) return;
    const quote = latest.current.stockQuotes[item.symbol];
    const sold: SoldStockItem = {
      ...item,
      // 直接取 UTC 現在時間的話,台灣早上 8 點前會記成前一天
      removedDate: localNoonIso(),
      exitPrice: quote?.price,
      exitCurrency: quote?.currency,
    };
    setSoldStocks(prev => [sold, ...prev]);
    setStockItems(prev => prev.filter(i => i.id !== id));
    undoToast(`已將「${symbol}」移至歷史持有`, () => {
      setSoldStocks(prev => prev.filter(s => !(s.id === item.id && s.removedDate === sold.removedDate)));
      setStockItems(prev => restoreInto(prev, item, index));
    });
  }, [setSoldStocks, setStockItems, undoToast]);

  // 賣出(可部分):成本依股數比例分攤,賣出部分寫入歷史持有並記錄稅費
  const sell = useCallback((id: string, input: SellInput) => {
    const item = latest.current.stockItems.find(i => i.id === id);
    if (!item || input.shares <= 0) return;
    const { soldCost, remaining } = splitForSell(item, input.shares);
    const soldShares = Math.min(input.shares, item.shares);
    const quote = latest.current.stockQuotes[item.symbol];
    const sold: SoldStockItem = {
      ...item,
      id: remaining ? `${item.id}-s${Date.now()}` : item.id,
      shares: soldShares,
      avgCost: soldCost,
      collateralShares: 0,
      removedDate: localNoonIso(input.date),
      exitPrice: input.price,
      exitCurrency: quote?.currency ?? (isUSDPosition(item.symbol) ? 'USD' : 'TWD'),
      kind: 'sell',
      sellFee: input.fee,
      sellTax: input.tax,
    };
    setSoldStocks(prev => [sold, ...prev]);
    setStockItems(prev => remaining
      ? prev.map(i => i.id === id ? remaining : i)
      : prev.filter(i => i.id !== id));
    const pnl = realizedProfit(soldCost, { ...input, shares: soldShares });
    // 隱藏金額時不在提示裡露出股數與損益
    toast(f.show
      ? `已賣出 ${item.symbol} ${formatQty(soldShares, getMarket(item.symbol))}，已實現 ${f.signed(pnl)}`
      : `已賣出 ${item.symbol}`, 'success');
  }, [setSoldStocks, setStockItems, toast, f]);

  const buy = useCallback((id: string, input: BuyInput) => {
    setStockItems(prev => prev.map(i => i.id === id ? applyBuy(i, input, () => crypto.randomUUID()) : i));
    toast('已加碼並更新均價', 'success');
  }, [setStockItems, toast]);

  const update = useCallback((id: string, patch: Partial<StockItem>) => {
    setStockItems(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item));
  }, [setStockItems]);

  // 從歷史紀錄還原回持倉(沿用原 id:已從持倉移除,不會碰撞)
  const restore = useCallback((sold: SoldStockItem) => {
    const { removedDate: _r, exitPrice: _p, exitCurrency: _c, kind: _k, sellFee: _f, sellTax: _t, ...rest } = sold;
    setStockItems(prev => [...prev, rest]);
    setSoldStocks(prev => prev.filter(s => s.id !== sold.id));
    toast(`已還原「${sold.symbol}」至持倉`, 'success');
  }, [setSoldStocks, setStockItems, toast]);

  // 永久刪除歷史紀錄(可復原)
  const purge = useCallback((sold: SoldStockItem) => {
    const index = latest.current.soldStocks.indexOf(sold);
    setSoldStocks(prev => prev.filter(s => s !== sold));
    undoToast(`已刪除「${sold.symbol}」歷史紀錄`, () => {
      setSoldStocks(prev => (prev.includes(sold) ? prev : [...prev.slice(0, index), sold, ...prev.slice(index)]));
    });
  }, [setSoldStocks, undoToast]);

  return { add, remove, sell, buy, update, restore, purge };
}
