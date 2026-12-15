"use client";

import { useMemo, useState } from 'react';
import { signInWithGoogle } from '../../lib/googleSignIn';
import Link from 'next/link';
import { Rocket, Check, ChevronDown, ChevronUp, X, ArrowRight, PartyPopper, HeartPulse, Flame } from 'lucide-react';
import { useGoals, usePortfolioSummary } from '../../context/AppContext';
import { useAssetContext } from '../../context/AssetContext';
import { useCashFlowContext } from '../../context/CashFlowContext';
import { useStockContext } from '../../context/StockContext';
import { useRepositories } from '../../context/RepositoryContext';
import { useStickyState } from '../../hooks/useStickyState';
import { isDemoId } from '../../lib/demoData';
import { ImportModal } from '../lazyDialogs';
import { GETTING_STARTED_HIDDEN_KEY } from '../../lib/onboardingKeys';

type Step = {
  key: string;
  title: string;
  desc: string;
  done: boolean;
  optional?: boolean;
  cta: string;
  href?: string;
  anchor?: string;
  onClick?: () => void;
  /** 次要動作（例如「或匯入 Excel」） */
  alt?: { label: string; onClick: () => void };
};

function scrollToId(id: string) {
  // 記在網址上:首頁看到 #section-goals 會展開收合的財務目標
  if (window.location.hash !== `#${id}`) {
    window.history.replaceState(null, '', `#${id}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const isSmallScreen = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;

interface GettingStartedGuideProps {
  isDemoData: boolean;
  onClearDemo: () => void;
}

/**
 * 首頁「新手入門」清單：依實際資料自動判斷每一步是否完成，
 * 讓新使用者知道下一步該做什麼、每個功能在哪裡。全部完成後顯示一次完成卡片。
 */
export function GettingStartedGuide({ isDemoData, onClearDemo }: GettingStartedGuideProps) {
  const { stockItems } = useStockContext();
  const { cashflowTemplate, monthlyRecords } = useCashFlowContext();
  const { assets } = useAssetContext();
  const { assetsLoading } = usePortfolioSummary();
  const { goals } = useGoals();
  const { mode } = useRepositories();
  const [hidden, setHidden] = useStickyState<boolean>(false, GETTING_STARTED_HIDDEN_KEY);
  // 手機畫面預設收合，只顯示「下一步」，避免清單佔滿整個螢幕
  const [collapsed, setCollapsed] = useState(isSmallScreen);
  const [showImport, setShowImport] = useState(false);

  const steps = useMemo<Step[]>(() => {
    const hasOwnAssets = !isDemoData && assets.some(c => c.items.length > 0);
    const allCashflow = [...cashflowTemplate.income, ...cashflowTemplate.expense];
    const hasOwnCashflow =
      allCashflow.some(i => !isDemoId(i.id)) || Object.keys(monthlyRecords).length > 0;
    const hasOwnStocks = stockItems.some(s => !isDemoId(s.id));
    const hasOwnGoals = goals.some(g => !isDemoId(g.id));

    return [
      {
        key: 'demo',
        title: '先逛逛範例資料',
        desc: '畫面上的數字都是示範用，看完圖表與分析的樣子後，就可以清除換成自己的資料。',
        done: !isDemoData,
        cta: '清除範例資料',
        onClick: onClearDemo,
      },
      {
        key: 'assets',
        title: '登錄你的資產與負債',
        desc: '在「資產分佈」各類別卡片按「新增項目」，輸入名稱與金額即可；信用卡費等填在「負債明細」。',
        done: hasOwnAssets,
        cta: '前往填寫',
        anchor: 'section-assets',
        alt: { label: '或匯入 Excel', onClick: () => setShowImport(true) },
      },
      {
        key: 'cashflow',
        title: '設定每月收入與支出',
        desc: '填入薪水、房租、伙食等固定收支，系統會算出儲蓄率、現金可撐幾個月與財務健康分數。',
        done: hasOwnCashflow,
        cta: '前往收支管理',
        href: '/cashflow',
      },
      {
        key: 'stocks',
        title: '加入股票持倉',
        desc: '輸入股票代號、股數與成本，會自動抓即時股價並把市值計入「投資」類別。',
        done: hasOwnStocks,
        optional: true,
        cta: '前往股票',
        href: '/stocks',
      },
      {
        key: 'networth-goal',
        title: '設定淨資產目標',
        desc: '在淨資產卡片設定一個目標數字（例如 1000 萬），系統會依每月結餘估算還要多久達成。',
        done: goals.some(g => g.trackNetWorth),
        cta: '去設定',
        anchor: 'section-networth',
      },
      {
        key: 'goals',
        title: '建立一個財務目標',
        desc: '緊急預備金、購屋頭期款、旅遊基金…可以連結資產項目，自動追蹤進度。',
        done: hasOwnGoals,
        cta: '建立目標',
        anchor: 'section-goals',
      },
      {
        key: 'cloud',
        title: '登入 Google 帳號同步',
        desc: '目前資料只存在這台裝置的瀏覽器。登入後可跨手機、電腦同步，也能收到每月資產報表。登入即表示同意服務條款與隱私權政策（見頁尾）。',
        done: mode === 'cloud',
        optional: true,
        cta: '使用 Google 登入',
        onClick: () => { void signInWithGoogle(); },
      },
    ];
  }, [isDemoData, assets, cashflowTemplate, monthlyRecords, stockItems, goals, mode, onClearDemo]);

  const doneCount = steps.filter(s => s.done).length;
  const allDone = doneCount === steps.length;
  const nextStep = steps.find(s => !s.done);

  if (showImport) return <ImportModal onClose={() => setShowImport(false)} />;
  if (assetsLoading || hidden) return null;

  if (allDone) {
    return (
      <div className="mb-6 flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl px-5 py-4">
        <PartyPopper className="w-6 h-6 text-emerald-600 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-emerald-900">太棒了！你的財務全貌已經建好 🎉</p>
          <p className="text-xs text-emerald-700 mt-1">接下來可以看看系統幫你做的分析：</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <Link href="/health" className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700">
              <HeartPulse className="w-3.5 h-3.5" /> 財務健康分數
            </Link>
            <Link href="/fire" className="flex items-center gap-1 px-3 py-1.5 bg-white text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100">
              <Flame className="w-3.5 h-3.5" /> 試算何時能財務自由
            </Link>
          </div>
        </div>
        <button
          onClick={() => setHidden(true)}
          className="p-1 text-emerald-400 hover:text-emerald-600"
          aria-label="關閉"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const pct = Math.round((doneCount / steps.length) * 100);
  const visibleSteps = collapsed ? (nextStep ? [nextStep] : []) : steps;

  return (
    <div className="mb-6 bg-white border border-indigo-100 rounded-2xl shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-4 sm:px-5 py-4 bg-gradient-to-r from-indigo-50 to-white">
        <div className="bg-indigo-600 text-white w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
          <Rocket className="w-4.5 h-4.5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900">新手入門：5 分鐘建立你的財務全貌</p>
          <div className="flex items-center gap-2 mt-1.5">
            <div className="h-1.5 flex-1 max-w-48 bg-indigo-100 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-indigo-700 font-medium shrink-0">{doneCount} / {steps.length} 完成</span>
          </div>
        </div>
        <button
          onClick={() => setCollapsed(c => !c)}
          className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
          aria-label={collapsed ? '展開全部步驟' : '只顯示下一步'}
        >
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
        <button
          onClick={() => setHidden(true)}
          className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
          aria-label="不再顯示入門清單"
          title="不再顯示"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <ol className="divide-y divide-gray-50">
        {visibleSteps.map(step => {
          const idx = steps.indexOf(step);
          const isNext = step === nextStep;
          const ctaClass = isNext
            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
            : 'bg-white text-indigo-600 border border-indigo-200 hover:bg-indigo-50';
          return (
            <li
              key={step.key}
              className={`grid grid-cols-[auto_1fr] sm:flex items-start gap-x-3 gap-y-2 px-4 sm:px-5 py-3 ${isNext ? 'bg-indigo-50/40' : ''}`}
            >
              <span
                className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                  step.done ? 'bg-emerald-500 text-white' : isNext ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-500'
                }`}
              >
                {step.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-semibold ${step.done ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                  {step.title}
                  {step.optional && !step.done && (
                    <span className="ml-2 text-[11px] font-medium text-gray-400">選填</span>
                  )}
                </p>
                {!step.done && <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{step.desc}</p>}
              </div>
              {!step.done && (
                <div className="col-start-2 flex flex-wrap items-center gap-3 shrink-0">
                  {step.alt && (
                    <button onClick={step.alt.onClick} className="text-xs font-medium text-gray-500 hover:text-indigo-600 underline underline-offset-2">
                      {step.alt.label}
                    </button>
                  )}
                  {step.href ? (
                    <Link
                      href={step.href}
                      className={`flex items-center gap-1 min-h-9 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${ctaClass}`}
                    >
                      {step.cta} <ArrowRight className="w-3 h-3" />
                    </Link>
                  ) : (
                    <button
                      onClick={() => (step.anchor ? scrollToId(step.anchor) : step.onClick?.())}
                      className={`min-h-9 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${ctaClass}`}
                    >
                      {step.cta}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {collapsed && (
        <button
          onClick={() => setCollapsed(false)}
          className="w-full text-center text-xs text-indigo-600 font-medium py-2 border-t border-gray-50 hover:bg-indigo-50/40"
        >
          查看全部 {steps.length} 個步驟
        </button>
      )}
    </div>
  );
}
