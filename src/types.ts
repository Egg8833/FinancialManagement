export type AssetItem = {
  id: string;
  name: string;
  amount: number;
};

export type AssetCategory = {
  id: string;
  title: string;
  description: string;
  colorClass: string;
  bgClass: string;
  updatedAt: string;
  items: AssetItem[];
};

export type LiabilityItem = {
  id: string;
  name: string;
  description: string;
  amount: number;
  updatedAt: string;
  icon: 'building' | 'creditCard';
};

export type LifeEvent = {
  id: string;
  name: string;
  age: number;
  type: 'income_jump' | 'expense_jump' | 'one_time_lump_sum';
  amount: number;
};

export type FireSettings = {
  currentAge: number;
  targetRetirementAge: number;
  annualReturnRate: number;
  inflationRate: number;
  swr: number;
  taxRate: number;
  currentNetWorth?: number;
  monthlyInvestment?: number;
  retirementMonthlyExpense?: number;
};

// ─── 以下從 AppContext.tsx 移入 ────────────────────────────────────────────────

export type StakingType = 'borrow' | 'earn';

export type StakingItem = {
  id: string;
  name: string;
  protocol: string;
  amount: number;
  value: number;
  apy: number;
  stakingType: StakingType;
  borrowDate?: string;
  repayDate?: string;
};

export type LoanType = 'installment' | 'revolving';

export type LoanItem = {
  id: string;
  name: string;
  bank: string;
  principal: number;
  initialPrincipal?: number;
  interestRate: number;
  monthlyPayment: number;
  paymentDay: number;
  remainingPeriods: number;
  loanType: LoanType;
  originalPeriods: number;
  nextPaymentDate?: string;
};

export type AssetSnapshot = {
  id: string;
  date: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  healthScore?: number;
  liquid?: number;
  investment?: number;
  fixed?: number;
  receivable?: number;
};

export type FinancialGoal = {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string;
  color: string;
  icon: 'home' | 'car' | 'travel' | 'emergency' | 'retirement' | 'education' | 'other';
  linkedAssetItemIds?: string[];
  /** 連結的股票持股(StockItem.id):以即時市值計入進度,股利再投入加碼後也會自動反映 */
  linkedStockIds?: string[];
};

export type StockSector =
  | '科技' | '金融' | '醫療' | '消費' | '工業'
  | '能源' | '原物料' | '房地產' | '公用事業' | '通訊' | '其他';

export type StockItem = {
  id: string;
  symbol: string;
  platform?: string;
  shares: number;
  avgCost: number;
  collateralShares?: number;
  notes?: string;
  purchaseDate?: string;
  sector?: StockSector;
  /** 買入紀錄（加碼時寫入；舊資料可能沒有） */
  trades?: StockTrade[];
  /** 到價提醒：現價 >= alertAbove（目標價）或 <= alertBelow（停損價）時提示，原幣別每股價格 */
  alertAbove?: number;
  alertBelow?: number;
};

export type StockTrade = {
  id: string;
  date: string;   // YYYY-MM-DD
  shares: number;
  price: number;  // 每股成交價（原幣別）
  fee: number;    // 手續費（原幣別）
};

// 已移除（賣出/清倉）的股票歷史紀錄
export type SoldStockItem = StockItem & {
  removedDate: string;   // 移除時間 (ISO)
  exitPrice?: number;    // 移除當下市價／實際賣出價（每股，原幣別）
  exitCurrency?: string; // 移除當下幣別
  /** 'sell' = 透過「賣出」實際成交（含稅費）；未設定 = 舊版直接移除，損益為估算 */
  kind?: 'sell';
  sellFee?: number;      // 賣出手續費（原幣別）
  sellTax?: number;      // 證交稅（原幣別）
};

export type StockQuote = {
  price: number;
  changePercent: number;
  currency: string;
  shortName?: string;
};

export type DividendRecord = {
  id: string;
  symbol: string;
  date: string;
  dividendPerShare: number;
  shares: number;
  currency: 'TWD' | 'USD';
  source: 'auto' | 'manual';
  type?: 'cash' | 'stock';  // 現金股利 (預設) 或 股票股利
};

export type CashFlowItem = {
  id: string;
  name: string;
  amount: number;
  category: string;
  isRecurring: boolean;
  customCategory?: string;
};

export type AnnualEntryCategory =
  | 'dividend' | 'bonus' | 'other_income'
  | 'one_time_expense' | 'travel' | 'medical' | 'equipment';

export type AnnualEntry = {
  id: string;
  year: number;
  month: number;
  name: string;
  amount: number;
  category: AnnualEntryCategory;
};

export type MonthRecord = {
  income: CashFlowItem[];
  expense: CashFlowItem[];
};

export type CashflowTemplate = {
  income: CashFlowItem[];
  expense: CashFlowItem[];
};
