"use client";

import { useEffect, useRef } from 'react';
import { useLoanContext } from '../LoanContext';
import { useAssetContext } from '../AssetContext';
import { useToast } from '../ToastContext';
import { planEarnMigration } from '../../lib/assetInterest';
import { ASSET_CATEGORY_TEMPLATES } from '../../lib/demoData';
import { isEarn } from '../../lib/stakingType';

/**
 * TODO(2027-03): 上線滿三個月後移除(連同 planEarnMigration、isEarn 相關判斷)。
 * 一次性:舊版負債頁的「生息資產」搬到總覽「流動資金」卡片(變成帶年利率的資產項目)。
 * 先寫資產、再移除 staking;中途失敗下次載入會再跑,已搬過的項目 id 相同不會重複加入。
 */
export function useEarnMigration(assetsLoading: boolean): void {
  const { allStakingItems, setStakingItems } = useLoanContext();
  const { assets, addCategory, updateCategory } = useAssetContext();
  const { toast } = useToast();
  const running = useRef(false);

  useEffect(() => {
    if (assetsLoading || running.current) return;
    const plan = planEarnMigration(assets, allStakingItems);
    if (!plan) return;
    running.current = true;

    if (plan.newItems.length > 0) {
      if (plan.categoryId) {
        const cat = assets.find(c => c.id === plan.categoryId)!;
        updateCategory(cat.id, { items: [...cat.items, ...plan.newItems] });
      } else {
        const tpl = ASSET_CATEGORY_TEMPLATES.find(t => t.id === 'liquid')!;
        addCategory({
          id: tpl.id, title: tpl.title, description: tpl.description,
          colorClass: tpl.colorClass, bgClass: tpl.bgClass, items: plan.newItems,
        });
      }
      toast(`已把 ${plan.newItems.length} 筆生息資產搬到總覽的「流動資金」，利率一併保留`);
    }
    setStakingItems(prev => prev.filter(i => !(isEarn(i) && !i.closedDate)));
    // 每次開網頁只搬一次;寫入失敗(已自動回滾)會在下次開網頁時重試
  }, [assetsLoading, assets, allStakingItems, addCategory, updateCategory, setStakingItems, toast]);
}
