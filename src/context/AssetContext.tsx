"use client";

import { createContext, useContext, ReactNode, useMemo, useCallback, useRef } from 'react';
import { insertAt } from '../lib/undo';
import type { AssetCategory, AssetItem, LiabilityItem, AssetSnapshot, PledgeItem, LoanItem } from '../types';
import { useRepositories } from './RepositoryContext';
import { useSyncedCollection, summarizeViews } from '../hooks/useSyncedCollection';
import { planSnapshotSave, persistSnapshotSave } from '../lib/snapshotMerge';
import { ConflictError } from '../repositories/types';
import { ApiError } from '../lib/apiClient';
import { useToast } from './ToastContext';
import { useSettingsContext } from './SettingsContext';
import { applyFxToAssets } from '../lib/fx';
import { markItemsUpdated, touchCategory } from '../lib/assetFreshness';
import { monthlyInterestFromAssets } from '../lib/assetInterest';
import { buildCombinedAssets, buildCombinedLiabilities, computeTotalAssets, computeTotalLiabilities } from '../lib/assetCalc';

/** 最後修改時間(ISO 8601);範例資料仍沿用舊值以便比對是否為未修改的範例 */
const nowTs = () => new Date().toISOString();

interface AssetContextType {
  assets: AssetCategory[];
  liabilities: LiabilityItem[];
  snapshots: AssetSnapshot[];
  /** 三份資料都已載入成功;載入中或任一份失敗都是 false(guest 模式首次 render 後恆 true) */
  assetsReady: boolean;
  /** 三份資料都有內容可顯示(載入成功,或載入中但有上次的本機快取) */
  assetsDisplayable: boolean;
  combinedAssets: AssetCategory[];
  combinedLiabilities: LiabilityItem[];
  totalAssets: number;
  totalLiabilities: number;
  /** 有年利率的資產項目每月利息合計 */
  monthlyAssetInterest: number;
  addCategory(input: { title: string; description: string; colorClass: string; bgClass: string; id?: string; items?: AssetItem[] }): void;
  updateCategory(id: string, patch: Partial<Omit<AssetCategory, 'id'>>): void;
  removeCategory(id: string): void;
  addAssetItem(categoryId: string, name: string, amount: number, extra?: Pick<AssetItem, 'currency' | 'foreignAmount' | 'apy'>): void;
  updateAssetItem(categoryId: string, itemId: string, patch: Partial<Omit<AssetItem, 'id'>>): void;
  /** 確認金額仍正確:只更新這些項目的時間,過期提醒隨之消失 */
  confirmAssetItems(categoryId: string, itemIds: string[]): void;
  removeAssetItem(categoryId: string, itemId: string): void;
  /** 復原刪除:把項目放回原位置(以最新狀態計算,可在刪除數秒後呼叫) */
  restoreAssetItem(categoryId: string, item: AssetItem, index: number): void;
  reorderAssetItems(categoryId: string, orderedIds: string[]): void;
  addLiability(input: { name: string; amount: number; description?: string; icon?: 'building' | 'creditCard' }): void;
  updateLiability(id: string, patch: Partial<Omit<LiabilityItem, 'id'>>): void;
  removeLiability(id: string): void;
  restoreLiability(item: LiabilityItem, index: number): void;
  saveSnapshot(snap: AssetSnapshot): void;        // 同日去重 + 保留最近 365 筆
  removeSnapshot(id: string): void;
  replaceAssets(data: AssetCategory[]): Promise<void>;
  replaceLiabilities(data: LiabilityItem[]): Promise<void>;
  replaceSnapshots(data: AssetSnapshot[]): Promise<void>;
  /**
   * 整批換掉資產與負債,成功後再清空快照(keepSnapshots 時保留);
   * 換資產失敗時 reject,快照與其他資料都不動
   */
  resetAssetData(
    data: { assets: AssetCategory[]; liabilities: LiabilityItem[] },
    beforeClearSnapshots?: () => void,
    opts?: { keepSnapshots?: boolean },
  ): Promise<void>;
}

const AssetContext = createContext<AssetContextType | undefined>(undefined);

export function useAssetContext() {
  const ctx = useContext(AssetContext);
  if (!ctx) throw new Error('useAssetContext must be used within an AssetProvider');
  return ctx;
}

interface AssetProviderProps {
  children: ReactNode;
  totalStockValueTWD: number;
  borrowItems: Pick<PledgeItem, 'id' | 'name' | 'protocol' | 'value' | 'apy'>[];
  loans: Pick<LoanItem, 'id' | 'name' | 'bank' | 'principal' | 'interestRate' | 'remainingPeriods' | 'loanType'>[];
}

export function AssetProvider({
  children, totalStockValueTWD, borrowItems, loans,
}: AssetProviderProps) {
  const { repos } = useRepositories();
  const { toast } = useToast();

  const onError = useCallback((e: unknown, reload: () => void) => {
    if (e instanceof ConflictError) {
      toast('資料已在其他裝置修改，已重新載入', 'error');
      reload();
    } else {
      toast('儲存失敗，變更已還原', 'error');
    }
  }, [toast]);

  const onLoadError = useCallback((e: unknown) => {
    // 401:確認登入前先開始載入,但其實已登出;稍後會退回訪客模式,不需提示
    if (e instanceof ApiError && e.status === 401) return;
    toast('載入雲端資料失敗，請重新整理頁面', 'error', { sticky: true });
  }, [toast]);

  const assetsCol = useSyncedCollection<AssetCategory>(repos.assets, onError, onLoadError);
  const liabCol = useSyncedCollection<LiabilityItem>(repos.liabilities, onError, onLoadError);
  const snapCol = useSyncedCollection<AssetSnapshot>(repos.snapshots, onError, onLoadError);

  // 外幣項目依最新匯率換算台幣;編輯時以換算後的值為基礎寫回,存檔的台幣金額也會跟著更新
  const { fxRates } = useSettingsContext();
  const assets = useMemo(() => applyFxToAssets(assetsCol.items, fxRates), [assetsCol.items, fxRates]);
  const liabilities = liabCol.items;
  const snapshots = snapCol.items;
  const { ready: assetsReady, displayable: assetsDisplayable } = summarizeViews([assetsCol, liabCol, snapCol]);

  // 復原用:undo 可能在刪除後數秒才觸發,需讀最新狀態而非刪除當下的 closure
  const latest = useRef({ assets, liabilities, assetsCol, liabCol });
  latest.current = { assets, liabilities, assetsCol, liabCol };

  // ── 資產分類操作 ──────────────────────────────────────────────
  const addCategory = useCallback((input: { title: string; description: string; colorClass: string; bgClass: string; id?: string; items?: AssetItem[] }) => {
    const { id, items, ...rest } = input;
    const cat: AssetCategory = { id: id ?? `cat-${Date.now()}`, ...rest, updatedAt: nowTs(), items: items ?? [] };
    assetsCol.apply([...assets, cat], r => r.create(cat));
  }, [assets, assetsCol]);

  const updateCategory = useCallback((id: string, patch: Partial<Omit<AssetCategory, 'id'>>) => {
    const target = assets.find(c => c.id === id);
    if (!target) return;
    const updated = { ...touchCategory(target, nowTs()), ...patch };
    assetsCol.apply(assets.map(c => (c.id === id ? updated : c)), r => r.update(updated));
  }, [assets, assetsCol]);

  const removeCategory = useCallback((id: string) => {
    assetsCol.apply(assets.filter(c => c.id !== id), r => r.remove(id));
  }, [assets, assetsCol]);

  const mutateCategoryItems = useCallback((categoryId: string, fn: (items: AssetItem[]) => AssetItem[]) => {
    const target = assets.find(c => c.id === categoryId);
    if (!target) return;
    const updated = touchCategory(target, nowTs(), fn);
    assetsCol.apply(assets.map(c => (c.id === categoryId ? updated : c)), r => r.update(updated));
  }, [assets, assetsCol]);

  const addAssetItem = useCallback((categoryId: string, name: string, amount: number, extra?: Pick<AssetItem, 'currency' | 'foreignAmount' | 'apy'>) => {
    if (!name.trim()) return;
    const item: AssetItem = { id: Date.now().toString(), name, amount, updatedAt: nowTs() };
    if (extra?.currency && extra.currency !== 'TWD' && typeof extra.foreignAmount === 'number') {
      item.currency = extra.currency;
      item.foreignAmount = extra.foreignAmount;
    }
    if (extra?.apy && extra.apy > 0) item.apy = extra.apy;
    mutateCategoryItems(categoryId, items => [...items, item]);
  }, [mutateCategoryItems]);

  const updateAssetItem = useCallback((categoryId: string, itemId: string, patch: Partial<Omit<AssetItem, 'id'>>) => {
    mutateCategoryItems(categoryId, items =>
      markItemsUpdated(items.map(i => (i.id === itemId ? { ...i, ...patch } : i)), [itemId], nowTs()));
  }, [mutateCategoryItems]);

  const confirmAssetItems = useCallback((categoryId: string, itemIds: string[]) => {
    mutateCategoryItems(categoryId, items => markItemsUpdated(items, itemIds, nowTs()));
  }, [mutateCategoryItems]);

  const removeAssetItem = useCallback((categoryId: string, itemId: string) => {
    mutateCategoryItems(categoryId, items => items.filter(i => i.id !== itemId));
  }, [mutateCategoryItems]);

  const restoreAssetItem = useCallback((categoryId: string, item: AssetItem, index: number) => {
    const { assets: cur, assetsCol: col } = latest.current;
    const target = cur.find(c => c.id === categoryId);
    if (!target || target.items.some(i => i.id === item.id)) return;
    const updated = touchCategory(target, nowTs(), items => insertAt(items, item, index));
    col.apply(cur.map(c => (c.id === categoryId ? updated : c)), r => r.update(updated));
  }, []);

  const reorderAssetItems = useCallback((categoryId: string, orderedIds: string[]) => {
    mutateCategoryItems(categoryId, items => {
      const byId = new Map(items.map(i => [i.id, i]));
      const reordered = orderedIds.map(id => byId.get(id)).filter((i): i is AssetItem => !!i);
      // 保留任何不在 orderedIds 內的項目（理論上不會發生，防呆用）
      const missing = items.filter(i => !orderedIds.includes(i.id));
      return [...reordered, ...missing];
    });
  }, [mutateCategoryItems]);

  // ── 負債操作 ─────────────────────────────────────────────────
  const addLiability = useCallback((input: { name: string; amount: number; description?: string; icon?: 'building' | 'creditCard' }) => {
    if (!input.name.trim()) return;
    const item: LiabilityItem = {
      id: Date.now().toString(), name: input.name, amount: input.amount,
      description: input.description ?? '自訂負債', updatedAt: nowTs(), icon: input.icon ?? 'creditCard',
    };
    liabCol.apply([...liabilities, item], r => r.create(item));
  }, [liabilities, liabCol]);

  const updateLiability = useCallback((id: string, patch: Partial<Omit<LiabilityItem, 'id'>>) => {
    const target = liabilities.find(i => i.id === id);
    if (!target) return;
    const updated = { ...target, ...patch, updatedAt: nowTs() };
    liabCol.apply(liabilities.map(i => (i.id === id ? updated : i)), r => r.update(updated));
  }, [liabilities, liabCol]);

  const removeLiability = useCallback((id: string) => {
    liabCol.apply(liabilities.filter(i => i.id !== id), r => r.remove(id));
  }, [liabilities, liabCol]);

  const restoreLiability = useCallback((item: LiabilityItem, index: number) => {
    const { liabilities: cur, liabCol: col } = latest.current;
    if (cur.some(i => i.id === item.id)) return;
    col.apply(insertAt(cur, item, index), r => r.create(item));
  }, []);

  // ── 快照操作 ─────────────────────────────────────────────────
  const saveSnapshot = useCallback((snap: AssetSnapshot) => {
    // 增量寫入(新增一筆 + 刪除同日/超量的舊筆),不可用 replaceAll:
    // 前端狀態若過期,整批覆蓋會刪光雲端歷史快照。
    const { next, removeIds } = planSnapshotSave(snapshots, snap);
    snapCol.apply(next, r => persistSnapshotSave(r, snap, removeIds));
  }, [snapshots, snapCol]);

  const removeSnapshot = useCallback((id: string) => {
    snapCol.apply(snapshots.filter(s => s.id !== id), r => r.remove(id));
  }, [snapshots, snapCol]);

  // ── 匯入/清除 ────────────────────────────────────────────────
  const replaceAssets = assetsCol.replace;
  const replaceLiabilities = liabCol.replace;
  const replaceSnapshots = snapCol.replace;

  const resetAssetData = useCallback(async (
    data: { assets: AssetCategory[]; liabilities: LiabilityItem[] },
    beforeClearSnapshots?: () => void,
    opts?: { keepSnapshots?: boolean },
  ) => {
    await Promise.all([replaceAssets(data.assets), replaceLiabilities(data.liabilities)]);
    beforeClearSnapshots?.();
    if (opts?.keepSnapshots) return;
    // 快照最後清:換資料的途中淨資產會變動,可能觸發當天自動快照
    await replaceSnapshots([]);
  }, [replaceAssets, replaceLiabilities, replaceSnapshots]);

  // ── 衍生值(呼叫 src/lib/assetCalc.ts 的共用純函式,前端與伺服器 cron 共用同一份邏輯)──
  const combinedAssets = useMemo(
    () => buildCombinedAssets(assets, totalStockValueTWD),
    [assets, totalStockValueTWD]
  );

  const combinedLiabilities = useMemo(
    () => buildCombinedLiabilities(liabilities, borrowItems, loans),
    [liabilities, borrowItems, loans]
  );

  const totalAssets = useMemo(() => computeTotalAssets(combinedAssets), [combinedAssets]);
  const totalLiabilities = useMemo(() => computeTotalLiabilities(combinedLiabilities), [combinedLiabilities]);
  const monthlyAssetInterest = useMemo(() => monthlyInterestFromAssets(assets), [assets]);

  const value = useMemo(() => ({
    assets, liabilities, snapshots, assetsReady, assetsDisplayable,
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, monthlyAssetInterest,
    addCategory, updateCategory, removeCategory,
    addAssetItem, updateAssetItem, confirmAssetItems, removeAssetItem, restoreAssetItem, reorderAssetItems,
    addLiability, updateLiability, removeLiability, restoreLiability,
    saveSnapshot, removeSnapshot,
    replaceAssets, replaceLiabilities, replaceSnapshots,
    resetAssetData,
  }), [assets, liabilities, snapshots, assetsReady, assetsDisplayable,
      combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, monthlyAssetInterest,
      addCategory, updateCategory, removeCategory,
      addAssetItem, updateAssetItem, confirmAssetItems, removeAssetItem, restoreAssetItem, reorderAssetItems,
      addLiability, updateLiability, removeLiability, restoreLiability,
      saveSnapshot, removeSnapshot,
      replaceAssets, replaceLiabilities, replaceSnapshots,
      resetAssetData]);

  return (
    <AssetContext.Provider value={value}>
      {children}
    </AssetContext.Provider>
  );
}
