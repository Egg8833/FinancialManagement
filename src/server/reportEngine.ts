import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { assets, liabilities, appState } from '../db/schema';
import { createEntityStore } from './entityStore';
import { getQuotes } from '../lib/quoteService';
import { buildCombinedAssets, buildCombinedLiabilities, computeTotalAssets, computeTotalLiabilities } from '../lib/assetCalc';
import { computeMonthCashflow, computeAverageMonthlyCashflow, type CashflowSources } from '../lib/cashflowCalc';
import { premiumsInMonth, annualPremium, isPaidUp } from '../lib/insurance';
import { withDividendIncome } from '../lib/dividendIncome';
import { computePledgeRatios, getPledgeAlertLevel, buildReportPledgeRatios, type PledgeRatio } from '../lib/pledgeCalc';
import { monthKey } from '../lib/utils';
import { checkPriceAlert, isUSDPosition, toTWDRate, totalStockValueTWD as calcTotalStockValueTWD } from '../lib/stockCalc';
import type { DividendOutlookInput } from '../lib/dividendOutlook';
import type { ReportPayload } from '../lib/reportEmail';
import { parseFinancialState } from './appStateParse';
import { isValidSymbol } from '../lib/symbolValidation';
import { buildSnapshot } from '../lib/snapshotUtils';
import { buildSnapshotDetail } from '../lib/snapshotDetail';
import { MARKET_SYMBOLS, toMarketSnapshot } from '../lib/marketIndex';
import { applyFxToAssets, type FxRates } from '../lib/fx';
import { monthlyPrincipalRepayment, totalMonthlyLoanPayments } from '../lib/loanUtils';
import { monthlyInterestFromAssets } from '../lib/assetInterest';
import type {
  AssetCategory, AssetSnapshot, LiabilityItem, StockItem, StakingItem, LoanItem,
  CashflowTemplate, MonthRecord, StockQuote, DividendRecord, AnnualEntry, CreditCard, InsurancePolicy,
  MarketIndexPoint,
} from '../types';
import { isBorrow, isEarn, stakingTypeOf } from '../lib/stakingType';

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
  fxRates: Record<string, number>;
  reportSchedule: 'none' | 'weekly' | 'monthly';
  lastReportSent: string;
  pledgeAlertLastSent: Record<'warning' | 'danger', string>;
  dividendRecords: DividendRecord[];
  annualEntries: AnnualEntry[];
  dividendReminder: boolean;
  dividendReminderSent: string[];
  priceAlertEmail: boolean;
  priceAlertSent: string[];
  billReminder: boolean;
  billReminderSent: string[];
  creditCards: CreditCard[];
  insurancePolicies: InsurancePolicy[];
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

/** 已還清的借款不計入目前負債、每月還款與質押維持率 */
function withoutClosed<T extends { stakingItems: StakingItem[]; loans: LoanItem[] }>(s: T): T {
  return { ...s, stakingItems: s.stakingItems.filter(i => !i.closedDate), loans: s.loans.filter(l => !l.closedDate) };
}

async function loadUserFinancialData(db: Db, userId: string): Promise<UserFinancialData> {
  const [assetRows, liabilityRows, state] = await Promise.all([
    assetsStore.getAll(db, userId),
    liabilitiesStore.getAll(db, userId),
    loadAppState(db, userId),
  ]);

  // app_state 為任意 JSON(可能是舊格式或損壞資料),逐欄寬鬆驗證後再計算
  const parsed = withoutClosed(parseFinancialState(state));
  return {
    ...parsed,
    // 外幣資產依最新匯率換算(與前端 AssetContext 同一套)
    assets: applyFxToAssets(assetRows.map(r => r.data as AssetCategory), parsed.fxRates as FxRates, parsed.usdToTwd),
    liabilities: liabilityRows.map(r => r.data as LiabilityItem),
  };
}

export interface UserReportResult {
  reportPayload: ReportPayload;
  pledgeAlert: { level: 'warning' | 'danger'; platform: string; ratio: number; pledgeData: PledgeRatio[] } | null;
  reportSchedule: 'none' | 'weekly' | 'monthly';
  lastReportSent: string;
  pledgeAlertLastSent: Record<'warning' | 'danger', string>;
  /** 股利概況的輸入(報表、除息提醒用;外部除息資料由排程視需要再查) */
  dividendInput: Omit<DividendOutlookInput, 'data' | 'today' | 'upcomingDays'>;
  dividendReminder: boolean;
  dividendReminderSent: string[];
  priceAlertEmail: boolean;
  priceAlertSent: string[];
  billReminder: boolean;
  billReminderSent: string[];
  creditCards: CreditCard[];
  insurancePolicies: InsurancePolicy[];
}

export type QuoteMap = Record<string, StockQuote>;

/** 一次向 Yahoo 查詢的代號數上限 */
const QUOTE_BATCH_SIZE = 100;

/**
 * 每日排程用:先收集「所有使用者」持有的股票代號,去重後分批一次查好,讓每位使用者共用。
 * 否則每個人持股組合不同、快取對不上,500 人就要打 500 次 Yahoo(慢且容易被限流)。
 * 某批查詢失敗不中斷,缺的代號之後由個別使用者計算時補查。
 */
export async function prefetchAllQuotes(db: Db): Promise<QuoteMap> {
  const rows = await db.select({ data: appState.data }).from(appState).where(eq(appState.id, 'stockItems'));
  const symbols = new Set<string>();
  for (const row of rows) {
    const value = (row.data as { value?: unknown } | null)?.value;
    if (!Array.isArray(value)) continue;
    for (const item of value) {
      const sym = (item as { symbol?: unknown } | null)?.symbol;
      if (typeof sym === 'string' && isValidSymbol(sym)) symbols.add(sym);
    }
  }
  // 大盤指數:每日快照都要記錄,一起查
  for (const sym of MARKET_SYMBOLS) symbols.add(sym);
  const list = [...symbols].sort();
  const result: QuoteMap = {};
  for (let i = 0; i < list.length; i += QUOTE_BATCH_SIZE) {
    try {
      const { data } = await getQuotes(list.slice(i, i + QUOTE_BATCH_SIZE));
      Object.assign(result, data);
    } catch (e) {
      console.error('[prefetchAllQuotes] batch failed:', e instanceof Error ? e.message : 'unknown');
    }
  }
  return result;
}

/** 取這位使用者需要的報價:優先用預先批次查好的,缺的才另外查 */
async function loadQuotes(stockItems: StockItem[], prefetched?: QuoteMap): Promise<QuoteMap> {
  const symbols = Array.from(new Set(stockItems.map(s => s.symbol)));
  if (symbols.length === 0) return {};
  const result: QuoteMap = {};
  const missing: string[] = [];
  for (const sym of symbols) {
    if (prefetched?.[sym]) result[sym] = prefetched[sym];
    else missing.push(sym);
  }
  if (missing.length > 0) {
    const { data } = await getQuotes(missing);
    Object.assign(result, data);
  }
  return result;
}

/** 大盤指數報價(每日快照用);查詢失敗不影響快照本身,回傳空陣列 */
async function loadMarket(prefetched?: QuoteMap): Promise<MarketIndexPoint[]> {
  const result: QuoteMap = {};
  const missing = MARKET_SYMBOLS.filter(sym => {
    if (prefetched?.[sym]) { result[sym] = prefetched[sym]; return false; }
    return true;
  });
  if (missing.length > 0) {
    try {
      const { data } = await getQuotes(missing);
      Object.assign(result, data);
    } catch (e) {
      console.error('[loadMarket] failed:', e instanceof Error ? e.message : 'unknown');
    }
  }
  return toMarketSnapshot(result);
}

/**
 * 由使用者資料與報價算出總覽數字(與前端 AppContext 同一套公式)。
 * monthKeyStr:要計算的月份(伺服器以台灣時區決定,避免月初清晨算到上個月)。
 */
function computePortfolio(fin: UserFinancialData, stockQuotes: Record<string, StockQuote>, monthKeyStr: string) {
  const borrowItems = fin.stakingItems.filter(i => isBorrow(i));
  const earnItems = fin.stakingItems.filter(i => isEarn(i));
  const stakingEarnTotal = earnItems.reduce((s, i) => s + i.value, 0);
  // 利息收入:資產項目年利率 + 尚未搬移的舊版生息資產(與前端 useInterestIncome 一致)
  const stakingEarnIncome = earnItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0) + monthlyInterestFromAssets(fin.assets);
  const stakingBorrowInterest = borrowItems.reduce((s, i) => s + (i.value * i.apy / 100 / 12), 0);
  const totalLoanMonthlyPayments = totalMonthlyLoanPayments(fin.loans);

  // 與首頁同一套:查不到報價的部位以成本計
  const totalStockValueTWD = calcTotalStockValueTWD(fin.stockItems, stockQuotes, fin.usdToTwd);

  const combinedAssets = buildCombinedAssets(fin.assets, totalStockValueTWD, stakingEarnTotal);
  const combinedLiabilities = buildCombinedLiabilities(fin.liabilities, borrowItems, fin.loans);
  const totalAssets = computeTotalAssets(combinedAssets);
  const totalLiabilities = computeTotalLiabilities(combinedLiabilities);
  const netWorth = totalAssets - totalLiabilities;

  // 當月收支:與前端收支頁、首頁同一個函式(含一次性、股利、利息、貸款、保費)
  const cashflowSources: CashflowSources = {
    monthlyRecords: fin.monthlyRecords,
    template: fin.cashflowTemplate,
    entries: withDividendIncome(fin.annualEntries, fin.dividendRecords, fin.usdToTwd),
    interestIncome: stakingEarnIncome,
    borrowInterest: stakingBorrowInterest,
    loanPayments: totalLoanMonthlyPayments,
    premiumsForMonth: key => premiumsInMonth(fin.insurancePolicies, key),
    annualPremiums: fin.insurancePolicies
      .filter(p => !isPaidUp(p, `${monthKeyStr}-01`))
      .reduce((s, p) => s + annualPremium(p), 0),
  };
  const monthCf = computeMonthCashflow(cashflowSources, monthKeyStr);
  // 健康分數用平均每月收支(與前端一致,不受單月繳保費或年終影響)
  const avgCf = computeAverageMonthlyCashflow(cashflowSources, monthKeyStr);
  const totalMonthlyIncome = monthCf.income;
  const totalMonthlyExpense = monthCf.expense;
  const monthlyNetCashFlow = monthCf.net;

  return {
    combinedAssets, combinedLiabilities, totalAssets, totalLiabilities, netWorth,
    totalMonthlyIncome, totalMonthlyExpense, monthlyNetCashFlow,
    expenseItems: monthCf.record.expense,
    avgMonthly: avgCf,
    monthlyPrincipalRepaid: monthlyPrincipalRepayment(fin.loans),
    monthlyDebtPayment: totalLoanMonthlyPayments + stakingBorrowInterest,
  };
}

/**
 * 伺服器端產生某天的資產快照(每日排程用),內容與前端「記錄今天」相同(含細項)。
 * 使用者沒有任何資產資料時回傳 null(不建立空白快照)。
 */
export async function computeUserSnapshot(
  db: Db, userId: string, opts: { date: string; history: AssetSnapshot[]; quotes?: QuoteMap },
): Promise<AssetSnapshot | null> {
  const fin = await loadUserFinancialData(db, userId);
  const stockQuotes = await loadQuotes(fin.stockItems, opts.quotes);
  const pf = computePortfolio(fin, stockQuotes, opts.date.slice(0, 7));
  if (pf.totalAssets === 0 && pf.netWorth === 0) return null;
  const market = await loadMarket(opts.quotes);
  return buildSnapshot({
    market,
    assets: fin.assets,
    combinedAssets: pf.combinedAssets,
    totalAssets: pf.totalAssets,
    totalLiabilities: pf.totalLiabilities,
    netWorth: pf.netWorth,
    // 健康分數用平均每月收支;細項(detail)仍記錄當月實際收支
    totalMonthlyIncome: pf.avgMonthly.income,
    totalMonthlyExpense: pf.avgMonthly.expense,
    monthlyNetCashFlow: pf.avgMonthly.net,
    snapshots: opts.history,
    date: opts.date,
    monthlyPrincipalRepaid: pf.monthlyPrincipalRepaid,
    monthlyDebtPayment: pf.monthlyDebtPayment,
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

export async function computeUserReport(db: Db, userId: string, quotes?: QuoteMap): Promise<UserReportResult> {
  const fin = await loadUserFinancialData(db, userId);
  const stockQuotes = await loadQuotes(fin.stockItems, quotes);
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
      stakingType: stakingTypeOf(item), monthlyInterest: item.value * item.apy / 100 / 12,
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
    dividendInput: {
      stocks: fin.stockItems.map(s => ({ symbol: s.symbol, shares: s.shares })),
      records: fin.dividendRecords,
      currencies: Object.fromEntries(fin.stockItems.map(s => [
        s.symbol, isUSDPosition(s.symbol, stockQuotes[s.symbol]) ? 'USD' as const : 'TWD' as const,
      ])),
      names: Object.fromEntries(Object.entries(stockQuotes).flatMap(([s, q]) => (q?.shortName ? [[s, q.shortName]] : []))),
      usdToTwd: fin.usdToTwd,
    },
    dividendReminder: fin.dividendReminder,
    dividendReminderSent: fin.dividendReminderSent,
    priceAlertEmail: fin.priceAlertEmail,
    priceAlertSent: fin.priceAlertSent,
    billReminder: fin.billReminder,
    billReminderSent: fin.billReminderSent,
    creditCards: fin.creditCards,
    insurancePolicies: fin.insurancePolicies,
  };
}
