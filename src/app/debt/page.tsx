"use client";

import { useState, useMemo, useEffect, useEffectEvent } from 'react';
import { AlertTriangle, AlertOctagon } from 'lucide-react';
import { usePortfolioSummary } from '../../context/AppContext';
import { useLoanContext } from '../../context/LoanContext';
import { useSettingsContext } from '../../context/SettingsContext';
import { useStockContext } from '../../context/StockContext';
import type { StakingItem, LoanItem } from '../../types';
import { PledgeAlertBanner } from '../../components/PledgeAlertBanner';
import { removeById, restoreInto } from '../../lib/undo';
import { useToast } from '../../context/ToastContext';
import dynamic from 'next/dynamic';
import { ChartSkeleton } from '../../components/ui/Skeleton';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { AnnualDebtCostCard } from '../../components/debt/AnnualDebtCostCard';
import { ClosedDebtsSection } from '../../components/debt/ClosedDebtsSection';
import { CreditCardSection } from '../../components/debt/CreditCardSection';

const LoanRefinanceCalc = dynamic(
  () => import('../../components/LoanRefinanceCalc').then(m => ({ default: m.LoanRefinanceCalc })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
const LoanPayoffTimeline = dynamic(
  () => import('../../components/LoanPayoffTimeline').then(m => ({ default: m.LoanPayoffTimeline })),
  { loading: () => <ChartSkeleton />, ssr: false }
);
import { isPaymentDue } from '../../lib/loanUtils';
import { LoanSection } from '../../components/debt/LoanSection';
import { BorrowSection } from '../../components/debt/BorrowSection';
import { StakingSection } from '../../components/debt/StakingSection';
import { PaymentDueDialog } from '../../components/debt/PaymentDueDialog';
import { computePledgeRatios, computeCollateralByPlatform, getPledgeAlertLevel } from '../../lib/pledgeCalc';
import { PageIntro } from '../../components/ui/PageIntro';
import { Term } from '../../components/ui/Term';
import { isBorrow, isEarn } from '../../lib/stakingType';

export default function BorrowingPage() {
  const { usdToTwd, showValues, enablePledgeTracking } = useSettingsContext();
  const { stockItems, stockQuotes } = useStockContext();
  const { loans, setLoans, recordLoanPayment, stakingItems, setStakingItems, allLoans, allStakingItems, borrowingLimits, setBorrowingLimits } = useLoanContext();
  const { assetsLoading } = usePortfolioSummary();
  const { toast, undoToast } = useToast();

  const [showPaymentDialog, setShowPaymentDialog] = useState(false);

  const installmentLoans = loans.filter(l => l.loanType === 'installment');
  const revolvingLoans = loans.filter(l => l.loanType === 'revolving');
  const borrowStaking = stakingItems.filter(i => isBorrow(i));
  const earnStaking = stakingItems.filter(i => isEarn(i));

  const dueLoans = useMemo(() =>
    installmentLoans.filter(l => l.principal > 0 && l.remainingPeriods > 0 && isPaymentDue(l.nextPaymentDate)),
    [installmentLoans]
  );

  // 只在載入完成時判斷一次;之後 dueLoans 變動(例如剛記錄還款)不重新彈出
  const openDueDialog = useEffectEvent(() => {
    if (dueLoans.length > 0) setShowPaymentDialog(true);
  });
  useEffect(() => {
    // 雲端資料載入完成前，loans 可能仍是示範資料；等載入完成再檢查一次到期提醒，
    // 避免對已刪除或尚未真正到期的示範貸款彈出還款提醒（且此彈窗只會 mount 時判斷一次，
    // 若在示範資料上誤觸發不會自動收回）
    if (assetsLoading) return;
    openDueDialog();
  }, [assetsLoading]);

  const expiringItems = useMemo(() => {
    const today = new Date();
    return borrowStaking
      .filter(item => !!item.repayDate)
      .map(item => {
        const daysLeft = Math.ceil(
          (new Date(item.repayDate!).getTime() - today.getTime()) / 86400000
        );
        return { ...item, daysLeft };
      })
      .filter(item => item.daysLeft <= 30)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [borrowStaking]);

  const totalLoanPrincipal = loans.reduce((s, l) => s + l.principal, 0);
  const totalLoanMonthly = loans.reduce((s, l) => s + l.monthlyPayment, 0);
  const totalBorrowValue = borrowStaking.reduce((s, i) => s + i.value, 0);
  const totalBorrowInterest = borrowStaking.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0);
  const totalEarnValue = earnStaking.reduce((s, i) => s + i.value, 0);
  const totalEarnIncome = earnStaking.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0);

  const borrowByPlatform = useMemo(() => {
    const map: Record<string, StakingItem[]> = {};
    for (const item of borrowStaking) {
      const p = (item.protocol || '未分類').trim();
      if (!map[p]) map[p] = [];
      map[p].push(item);
    }
    return map;
  }, [borrowStaking]);

  const pledgePlatforms = useMemo(() => Object.keys(borrowByPlatform), [borrowByPlatform]);

  const collateralByPlatform = useMemo(
    () => computeCollateralByPlatform(stockItems, stockQuotes, usdToTwd),
    [stockItems, stockQuotes, usdToTwd]
  );

  const pledgeRatios = useMemo(
    () => computePledgeRatios(stakingItems, stockItems, stockQuotes, usdToTwd),
    [stakingItems, stockItems, stockQuotes, usdToTwd]
  );

  const pledgeAlert = useMemo(() => getPledgeAlertLevel(pledgeRatios), [pledgeRatios]);
  const alertLevel: 'warning' | 'danger' | null = pledgeAlert?.level ?? null;
  const minRatio = pledgeAlert?.ratio ?? 0;
  const minPlatform = pledgeAlert?.platform ?? '';

  const handleDeleteLoan = (id: string, name: string) => {
    const { removed, index } = removeById(allLoans, id);
    if (!removed) return;
    setLoans(prev => prev.filter(l => l.id !== id));
    undoToast(`已刪除「${name}」。已還清請改按「已還清」，才會保留利息紀錄`, () => setLoans(prev => restoreInto(prev, removed, index)));
  };
  const handleUpdateLoan = (id: string, data: Partial<LoanItem>) =>
    setLoans(prev => prev.map(l => l.id === id ? { ...l, ...data } : l));
  const handleAddLoan = (loan: Omit<LoanItem, 'id'>) =>
    setLoans(prev => [...prev, { ...loan, id: Date.now().toString() }]);

  const handleDeleteStaking = (id: string, name: string) => {
    const { removed, index } = removeById(allStakingItems, id);
    if (!removed) return;
    setStakingItems(prev => prev.filter(i => i.id !== id));
    undoToast(`已刪除「${name}」。已還清請改用「還款 → 全部還清」，才會保留利息紀錄`, () => setStakingItems(prev => restoreInto(prev, removed, index)));
  };
  const handleUpdateStaking = (id: string, data: Partial<StakingItem>) =>
    setStakingItems(prev => prev.map(i => i.id === id ? { ...i, ...data } : i));
  const handleAddStaking = (item: Omit<StakingItem, 'id'>) =>
    setStakingItems(prev => [...prev, { ...item, id: Date.now().toString() }]);

  return (
    <>
      {enablePledgeTracking && alertLevel && (
        <PledgeAlertBanner level={alertLevel} platformName={minPlatform} ratio={minRatio} />
      )}
      {!assetsLoading && expiringItems.map(item => {
        const isDanger = item.daysLeft <= 7;
        return (
          <div
            key={`expiry-${item.id}`}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border mb-3 ${
              isDanger ? 'bg-red-50 border-red-300 text-red-800' : 'bg-yellow-50 border-yellow-300 text-yellow-800'
            }`}
          >
            {isDanger
              ? <AlertOctagon className="w-5 h-5 shrink-0 text-red-600" />
              : <AlertTriangle className="w-5 h-5 shrink-0 text-yellow-600" />}
            <p className="flex-1 text-sm font-medium">
              {isDanger
                ? `⚠️ 緊急：「${item.name}」（${item.protocol}）質押借款將於 ${item.daysLeft} 天後到期（${item.repayDate}），請立即安排還款`
                : `⏰ 注意：「${item.name}」（${item.protocol}）質押借款將於 ${item.daysLeft} 天後到期（${item.repayDate}）`}
            </p>
          </div>
        );
      })}

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">負債 &amp; 生息資產</h1>
        <p className="text-sm text-gray-500 mt-1">信貸、質押借款與活儲的統整追蹤</p>
      </div>

      <PageIntro
        id="debt"
        title="這頁可以幫你做什麼？"
        points={[
          <>登錄房貸、車貸、信貸等<b>分期貸款</b>：填本金、利率、剩餘期數，系統會算出還款進度與預計還清日，每月還款也會自動計入收支。</>,
          <>到了繳款日會提醒你，按「確認已還款」就會自動扣減剩餘期數與本金。</>,
          <>有 <Term k="質押" /> 借款的話可以追蹤 <Term k="維持率" />，並用「股價下跌模擬」看看跌多少會被追繳。</>,
          <>「還款進度總覽」一眼看出每筆貸款何時還清；「貸款再融資試算」幫你算換到較低利率能省多少利息。</>,
          <>「信用卡帳單」記錄每張卡的結帳日與繳款日，快到期會提醒你繳費。</>,
          <>「生息資產」可記錄活存、穩定幣理財等有利息收入的部位，收益會自動計入首頁資產。</>,
        ]}
        tip="沒有貸款的話這頁可以先略過；有的話先從金額最大的那筆開始填。"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-2 h-7 bg-rose-500 rounded-full" />
            <span className="font-bold text-gray-700">信貸</span>
          </div>
          <p className="text-xs text-gray-500">總負債</p>
          <p className="text-xl font-bold text-rose-600 mb-1">{showValues ? totalLoanPrincipal.toLocaleString('en-US') : '****'}</p>
          <p className="text-xs text-gray-500">每月還款 <span className="font-semibold text-gray-800">{showValues ? totalLoanMonthly.toLocaleString('en-US') : '****'}</span></p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-2 h-7 bg-indigo-500 rounded-full" />
            <span className="font-bold text-gray-700">質押借款</span>
          </div>
          <p className="text-xs text-gray-500">借款本金</p>
          <p className="text-xl font-bold text-indigo-700 mb-1">{showValues ? totalBorrowValue.toLocaleString('en-US') : '****'}</p>
          <p className="text-xs text-gray-500">每月利息 <span className="font-semibold text-rose-600">{showValues ? Math.round(totalBorrowInterest).toLocaleString('en-US') : '****'}</span></p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-2 h-7 bg-emerald-500 rounded-full" />
            <span className="font-bold text-gray-700">活儲 / Earn</span>
          </div>
          <p className="text-xs text-gray-500">存入資產</p>
          <p className="text-xl font-bold text-emerald-600 mb-1">{showValues ? totalEarnValue.toLocaleString('en-US') : '****'}</p>
          <p className="text-xs text-gray-500">每月收益 <span className="font-semibold text-emerald-600">{showValues ? Math.round(totalEarnIncome).toLocaleString('en-US') : '****'}</span></p>
        </div>
      </div>

      <ErrorBoundary><AnnualDebtCostCard /></ErrorBoundary>

      <LoanSection
        installmentLoans={installmentLoans}
        revolvingLoans={revolvingLoans}
        onRecord={recordLoanPayment}
        onDelete={handleDeleteLoan}
        onUpdate={handleUpdateLoan}
        onAdd={handleAddLoan}
      />

      <ErrorBoundary><LoanPayoffTimeline /></ErrorBoundary>
      <ErrorBoundary><LoanRefinanceCalc /></ErrorBoundary>

      <div className="my-8 border-t border-gray-100" />

      <CreditCardSection />

      <div className="my-8 border-t border-gray-100" />

      <BorrowSection
        pledgePlatforms={pledgePlatforms}
        borrowByPlatform={borrowByPlatform}
        collateralByPlatform={collateralByPlatform}
        borrowingLimits={borrowingLimits}
        setBorrowingLimits={setBorrowingLimits}
        onAdd={handleAddStaking}
        onUpdate={handleUpdateStaking}
        onDelete={handleDeleteStaking}
      />

      <ClosedDebtsSection />

      <div className="my-8 border-t border-gray-100" />

      <StakingSection
        title="活儲 / Earn"
        accentColor="bg-emerald-500"
        type="earn"
        items={earnStaking}
        onAdd={handleAddStaking}
        onUpdate={handleUpdateStaking}
        onDelete={handleDeleteStaking}
      />
      {showPaymentDialog && dueLoans.length > 0 && (
        <PaymentDueDialog
          loans={dueLoans}
          onRecord={id => { recordLoanPayment(id); toast('還款已記錄'); }}
          onClose={() => setShowPaymentDialog(false)}
        />
      )}
    </>
  );
}
