import type { Db } from '../db/client';
import { assets, liabilities, appState } from '../db/schema';
import { createEntityStore } from './entityStore';
import { getQuotes } from '../lib/quoteService';
import { buildCombinedAssets, buildCombinedLiabilities, computeTotalAssets, computeTotalLiabilities } from '../lib/assetCalc';
import { computeMonthlyIncome, computeMonthlyExpense } from '../lib/cashflowCalc';
import { computePledgeRatios, getPledgeAlertLevel, buildReportPledgeRatios, type PledgeRatio } from '../lib/pledgeCalc';
import { monthKey } from '../lib/utils';
import { checkPriceAlert, toTWDRate } from '../lib/stockCalc';
import type { ReportPayload } from '../lib/mail';
import { parseFinancialState } from './appStateParse';
import { buildSnapshot } from '../lib/snapshotUtils';
import { buildSnapshotDetail } from '../lib/snapshotDetail';
import type {
  AssetCategory, AssetSnapshot, LiabilityItem, StockItem, StakingItem, LoanItem,
  CashflowTemplate, MonthRecord, StockQuote,
} from '../types';

const assetsStore = createEntityStore(assets);
const liabilitiesStore = createEntityStore(liabilities);
const appStateStore = createEntityStore(appState);

interface UserFinancialData {
  assets: AssetCategory[];
  liabilities: LiabilityItem[];
  stockItems: StockItem[];
  stakingItems: StakingItem[];
  loans: LoanItem[];
  cashflowTemplate: CashflowTemplate;
  monthlyRecords: Record<string, MonthRecord>;
  usdToTwd: number;
  reportSchedule: 'none' | 'weekly' | 'monthly';
  lastReportSent: string;
  pledgeAlertLastSent: Record<'warning' | 'danger', string>;
}

async function loadAppState(db: Db, userId: string): Promise<Record<string, unknown>> {
  const rows = await appStateStore.getAll(db, userId);
  const map: Record<string, unknown> = {};
  for (const row of rows) {
    const entry = row.data as { id: string; value: unknown };
    map[entry.id] = entry.value;
  }
  return map;
}

async function loadUserFinancialData(db: Db, userId: string): Promise<UserFinancialData> {
  const [assetRows, liabilityRows, state] = await Promise.all([
    assetsStore.getAll(db, userId),
    liabilitiesStore.getAll(db, userId),
    loadAppState(db, userId),
  ]);

  return {
    assets: assetRows.map(r => r.data as AssetCategory),
    liabilities: liabilityRows.map(r => r.data as LiabilityItem),
    // app_state 為任意 JSON(可能是舊格式或損壞資料),逐欄寬鬆驗證後再計算
    ...parseFinancialState(state),
  };
}

export interface UserReportResult {
  reportPayload: ReportPayload;
  pledgeAlert: { level: 'warning' | 'danger'; platform: string; ratio: number; pledgeData: PledgeRatio[] } | null;
  reportSchedule: 'none' | 'weekly' | 'monthly';
  lastReportSent: string;
  pledgeAlertLastSent: Record<'warning' | 'danger', string>;
}

async function loadQuotes(stockItems: StockItem[]): Promise<Record<string, StockQuote>> {
  const symbols = Array.from(new Set(stockItems.map(s => s.symbol)));
  if (symbols.length === 0) return {};
  const { data } = await getQuotes(symbols);
  return data;
}

/**
 * 由使用者資料與報價算出總覽數字(與前端 AppContext 同一套公式)。
 * monthKeyStr:要計算的月份(伺服器以台灣時區決定,避免月初清晨算到上個月)。
 */
function computePortfolio(fin: UserFinancialData, stockQuotes: Record<string, StockQuote>, monthKeyStr: string) {
  const borrowItems = fin.stakingItems.filter(i => (i.stakingType ?? 'borrow') === 'borrow');
  const earnItems = fin.stakingItems.filter(i => (i.stakingType ?? 'borrow') === 'earn');
  const stakingEarnTotal = earnItems.reduce((s, i) => s + i.value, 0);
  const stakingEarnIncome = earnItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0);
  const stakingBorrowInterest = borrowItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0);
  const totalLoanMonthlyPayments = fin.loans.reduce((s, l) => s + l.monthlyPayment, 0);

  const totalStockValueTWD = fin.stockItems.reduce((total, item) => {
    const quote = stockQuotes[item.symbol];
    if (!quote) return total;
    const value = quote.price * item.shares;
    return total + (quote.currency === 'USD' ? value * fin.usdToTwd : value);
  }, 0);

  const combinedAssets = buildCombinedAssets(fin.assets, totalStockValueTWD, stakingEarnTotal);
  const combinedLiabilities = buildCombinedLiabilities(fin.liabilities, borrowItems, fin.loans);
  const totalAssets = computeTotalAssets(combinedAssets);
  const totalLiabilities = computeTotalLiabilities(combinedLiabilities);
  const netWorth = totalAssets - totalLiabilities;

  const monthRecord = fin.monthlyRecords[monthKeyStr];
  const totalMonthlyIncome = computeMonthlyIncome(monthRecord, fin.cashflowTemplate, stakingEarnIncome);
  const totalMonthlyExpense = computeMonthlyExpense(monthRecord, fin.cashflowTemplate, stakingBorrowInterest, totalLoanMonthlyPayments);
  const monthlyNetCashFlow = totalMonthlyIncome - totalMonthlyExpense;

  return {
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, netWorth,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    expenseItems: (monthRecord ?? fin.cashflowTemplate).expense,
  };
}

/**
 * 伺服器端產生某天的資產快照(每日排程用),內容與前端「記錄今天」相同(含細項)。
 * 使用者沒有任何資產資料時回傳 null(不建立空白快照)。
 */
export async function computeUserSnapshot(
  db: Db, userId: string, opts: { date: string; history: AssetSnapshot[] },
): Promise<AssetSnapshot | null> {
  const fin = await loadUserFinancialData(db, userId);
  const stockQuotes = await loadQuotes(fin.stockItems);
  const pf = computePortfolio(fin, stockQuotes, opts.date.slice(0, 7));
  if (pf.totalAssets === 0 && pf.netWorth === 0) return null;
  return buildSnapshot({
    assets: fin.assets,
    combinedAssets: pf.combinedAssets,
    totalAssets: pf.totalAssets,
    totalLiabilities: pf.totalLiabilities,
    netWorth: pf.netWorth,
    totalMonthlyIncome: pf.totalMonthlyIncome,
    totalMonthlyExpense: pf.totalMonthlyExpense,
    monthlyNetCashFlow: pf.monthlyNetCashFlow,
    snapshots: opts.history,
    date: opts.date,
    detail: buildSnapshotDetail({
      combinedAssets: pf.combinedAssets,
      combinedLiabilities: pf.combinedLiabilities,
      stocks: fin.stockItems,
      quotes: stockQuotes,
      usdToTwd: fin.usdToTwd,
      expenseItems: pf.expenseItems,
      totalMonthlyIncome: pf.totalMonthlyIncome,
      totalMonthlyExpense: pf.totalMonthlyExpense,
    }),
  });
}

export async function computeUserReport(db: Db, userId: string): Promise<UserReportResult> {
  const fin = await loadUserFinancialData(db, userId);
  const stockQuotes = await loadQuotes(fin.stockItems);
  const {
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, netWorth,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
  } = computePortfolio(fin, stockQuotes, monthKey(new Date()));

  const pledgeRatios = computePledgeRatios(fin.stakingItems, fin.stockItems, stockQuotes, fin.usdToTwd);
  // 質押擔保品追蹤已固定開啟(與前端 SettingsContext 一致),不再讀取舊的 enablePledgeTracking 設定
  const alert = getPledgeAlertLevel(pledgeRatios);

  const reportPayload: ReportPayload = {
    totalAssets, totalLiabilities, netWorth,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    usdToTwd: fin.usdToTwd,
    combinedAssets: combinedAssets.map(cat => ({
      title: cat.title, items: cat.items.map(i => ({ name: i.name, amount: i.amount })),
    })),
    combinedLiabilities: combinedLiabilities.map(item => ({
      name: item.name, description: item.description, amount: item.amount,
    })),
    loans: fin.loans.map(loan => ({
      name: loan.name, bank: loan.bank, principal: loan.principal, interestRate: loan.interestRate,
      monthlyPayment: loan.monthlyPayment, remainingPeriods: loan.remainingPeriods,
    })),
    stakingItems: fin.stakingItems.map(item => ({
      name: item.name, protocol: item.protocol, value: item.value, apy: item.apy,
      stakingType: item.stakingType ?? 'borrow', monthlyInterest: item.value * item.apy / 100 / 12,
      borrowDate: item.borrowDate, repayDate: item.repayDate,
    })),
    stockItems: fin.stockItems.map(stock => {
      const quote = stockQuotes[stock.symbol];
      const currentPrice = quote?.price || 0;
      const currency = quote?.currency || 'TWD';
      const changePercent = quote?.changePercent || 0;
      const marketValueRaw = currentPrice * stock.shares;
      const marketValueTWD = currency === 'USD' ? marketValueRaw * fin.usdToTwd : marketValueRaw;
      // 無報價時仍依市場判斷幣別換匯（避免美股成本被當成台幣）
      const costBasis = stock.avgCost * toTWDRate(stock.symbol, quote, fin.usdToTwd);
      const unrealizedPnL = marketValueTWD - costBasis;
      const unrealizedPnLPct = costBasis > 0 ? (unrealizedPnL / costBasis) * 100 : 0;
      const hit = checkPriceAlert(stock, quote);
      const priceAlert = hit ? { hit, target: (hit === 'above' ? stock.alertAbove : stock.alertBelow)! } : undefined;
      return {
        priceAlert,
        symbol: stock.symbol, shortName: quote?.shortName, platform: stock.platform,
        shares: stock.shares, avgCost: stock.avgCost, currentPrice, currency, changePercent,
        marketValueTWD: Math.round(marketValueTWD), costBasis: Math.round(costBasis),
        unrealizedPnL: Math.round(unrealizedPnL), unrealizedPnLPct,
      };
    }),
    pledgeRatioData: buildReportPledgeRatios(pledgeRatios),
    generatedAt: new Date().toISOString(),
  };

  return {
    reportPayload,
    pledgeAlert: alert ? { ...alert, pledgeData: pledgeRatios } : null,
    reportSchedule: fin.reportSchedule,
    lastReportSent: fin.lastReportSent,
    pledgeAlertLastSent: fin.pledgeAlertLastSent,
  };
}
