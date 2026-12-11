"use client";

import { useState, type ReactNode } from 'react';
import { useDataActions, usePortfolioSummary } from '../../context/AppContext';
import { useAssetContext } from '../../context/AssetContext';
import { useLoanContext } from '../../context/LoanContext';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import { useToast } from '../../context/ToastContext';
import { isDemoAssets } from '../../lib/demoData';
import { clearPledgeDraft, draftPledgeItem, loadPledgeDraft, mergeDraftHoldings } from '../../lib/pledgeDraft';

/**
 * 從公開的質押試算頁帶著結果進站時,確認後才寫入資料。
 * 沒有待存的試算時顯示 fallback(新手歡迎視窗),避免兩個視窗疊在一起。
 */
export function PledgeDraftPrompt({ fallback }: { fallback: ReactNode }) {
  const [draft, setDraft] = useState(loadPledgeDraft);
  const [platform, setPlatform] = useState('');
  const { syncing } = usePortfolioSummary();
  const { assets } = useAssetContext();
  const { setPledgeItems } = useLoanContext();
  const { setStockItems } = useStockContext();
  const { setOnboardingDone } = useSettingsContext();
  const { clearDemoData } = useDataActions();
  const { toast } = useToast();

  if (!draft) return fallback;
  // 雲端資料確認前寫入會被拒絕
  if (syncing) return null;

  const isDemo = isDemoAssets(assets);
  const close = () => { clearPledgeDraft(); setDraft(null); };
  const confirm = () => {
    if (isDemo) clearDemoData({ keepCategories: true });
    setStockItems(prev => mergeDraftHoldings(prev, draft, platform, () => crypto.randomUUID()));
    const pledge = draftPledgeItem(draft, platform, crypto.randomUUID());
    setPledgeItems(prev => [...prev, pledge]);
    setOnboardingDone(true);
    toast('已存入質押借款與擔保品');
    close();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-labelledby="pledge-draft-title" className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 my-auto">
        <h2 id="pledge-draft-title" className="text-lg font-bold text-gray-900">存入剛才的質押試算？</h2>
        <dl className="mt-4 text-sm space-y-2 tabular-nums text-gray-800">
          <div className="flex justify-between gap-3">
            <dt className="text-gray-500">借款</dt>
            <dd>{draft.borrow.toLocaleString()} 元，年利率 {draft.ratePct}%</dd>
          </div>
          {draft.holdings.map((h, i) => (
            <div key={i} className="flex justify-between gap-3">
              <dt className="text-gray-500">擔保品</dt>
              <dd>{h.symbol.replace(/\.TWO?$/, '')}，{h.lots.toLocaleString()} 張</dd>
            </div>
          ))}
        </dl>
        <label className="block mt-4 text-sm text-gray-600">
          券商（選填）
          <input
            type="text"
            value={platform}
            onChange={e => setPlatform(e.target.value)}
            placeholder="如 元大"
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-base outline-none focus:border-indigo-500"
          />
        </label>
        <ul className="mt-4 text-sm text-gray-600 list-disc pl-5 space-y-1">
          <li>新加入的持股，成本先以剛才的股價計算，請到「投資」頁改成實際成本。</li>
          {isDemo && <li>目前畫面上的範例資料會一併清除。</li>}
        </ul>
        <div className="mt-6 flex gap-2 justify-end">
          <button onClick={close} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">不存入</button>
          <button onClick={confirm} className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg">存入</button>
        </div>
      </div>
    </div>
  );
}
