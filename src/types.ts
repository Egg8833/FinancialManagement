export type AssetCurrency = 'TWD' | 'USD' | 'JPY' | 'EUR' | 'CNY' | 'HKD' | 'GBP' | 'AUD';

export type AssetItem = {
  id: string;
  name: string;
  /** 台幣金額(外幣項目為依匯率換算後的值,所有加總都用這個欄位) */
  amount: number;
  /** 幣別;省略或 TWD 表示台幣 */
  currency?: AssetCurrency;
  /** 外幣原幣金額(currency 為外幣時才有) */
  foreignAmount?: number;
  /** 年利率 %(活存、定存、理財等有利息的項目);每月利息自動計入收入 */
  apy?: number;
  /** 最後更新或確認金額的時間(ISO 8601);舊資料沒有時沿用類別的 updatedAt */
  updatedAt?: string;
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

export type PledgeItem = {
  id: string;
  name: string;
  protocol: string;
  amount: number;
  value: number;
  apy: number;
  borrowDate?: string;
  /** 預計最後償還日 */
  repayDate?: string;
  /** 還款紀錄(部分還款、還清);value 為扣除這些還款後的目前本金 */
  repayments?: Repayment[];
  /** 已還清日:設定後不再計入目前負債、質押維持率,但保留供年度利息計算 */
  closedDate?: string;
};

export type Repayment = {
  id: string;
  date: string;   // YYYY-MM-DD,當天起本金減少
  amount: number;
  /** 還清那一筆(復原時移除) */
  final?: boolean;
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
  /** 已還清日(含提前清償):設定後不再計入目前負債,但保留供年度還款計算 */
  closedDate?: string;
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
  /** 當天的細項明細(2026-12 起才有;舊快照沒有) */
  detail?: SnapshotDetail;
  /** 雲端列表只回傳摘要:伺服器上有細項但尚未載入(開啟明細時再以單筆 API 取得) */
  hasDetail?: boolean;
  /** 當天大盤指數(2026-12 起才有;舊快照沒有) */
  market?: MarketIndexPoint[];
};

/** 快照中的大盤指數:s 代號(如 ^TWII)、c 收盤點數、d 漲跌點數 */
export type MarketIndexPoint = { s: string; c: number; d: number };

/**
 * 快照細項的一行。欄位刻意用短鍵:訪客模式的快照存在 localStorage,最多 365 筆,
 * 每筆省下的位元組乘上 365 才不會撐爆瀏覽器儲存空間。
 *   k = 比對用的穩定鍵(項目 id)  n = 顯示名稱  a = 金額(TWD,取整)  g = 分組(類別、券商)
 */
export type SnapshotLine = { k: string; n: string; a: number; g?: string };

export type SnapshotDetail = {
  /** 資產項目(含自動帶入的股票市值、活存收益) */
  as: SnapshotLine[];
  /** 負債項目(含貸款、質押自動項) */
  li: SnapshotLine[];
  /** 個股市值 */
  st: SnapshotLine[];
  /** 當月支出項目 */
  ex: SnapshotLine[];
  /** 當月總收入 / 總支出 */
  inc: number;
  exp: number;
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
  /** 追蹤淨資產:目前金額自動等於淨資產(首頁「淨資產目標」即為這種目標) */
  trackNetWorth?: boolean;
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
  /** 漲跌點數(舊快取可能沒有,請用 quoteChangePoints) */
  change?: number;
  currency: string;
  shortName?: string;
  /** 是不是 ETF 或基金(集中度判斷用);來源沒給類型或舊快取時省略 */
  isFund?: boolean;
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

/** 信用卡帳單(只做繳費追蹤與提醒,不計入淨資產;要計入請在負債明細登錄) */
export type CreditCard = {
  id: string;
  name: string;
  bank: string;
  /** 結帳日(每月幾號,1-31,超過當月天數時以月底計) */
  statementDay: number;
  /** 繳款截止日(每月幾號,1-31) */
  dueDay: number;
  /** 本期應繳金額 */
  billAmount: number;
  /** 已繳清的期別(繳款截止日所在月份 YYYY-MM) */
  paidPeriod?: string;
  /** 自動扣繳 */
  autopay?: boolean;
  creditLimit?: number;
  notes?: string;
};

export type InsuranceType = 'life' | 'medical' | 'accident' | 'cancer' | 'critical' | 'disability' | 'savings' | 'investment' | 'property' | 'other';
export type PremiumFrequency = 'annual' | 'semiannual' | 'quarterly' | 'monthly';

/** 保單 */
export type InsurancePolicy = {
  id: string;
  name: string;
  insurer: string;
  type: InsuranceType;
  /** 被保險人 */
  insured?: string;
  /** 每期保費(台幣) */
  premium: number;
  frequency: PremiumFrequency;
  /** 契約生效日 YYYY-MM-DD(繳費日以此推算) */
  startDate: string;
  /** 繳費年期;0 表示終身繳費或不限 */
  payYears: number;
  /** 保額(台幣;醫療日額等請填主要給付額) */
  coverage: number;
  /** 目前解約金/保單價值準備金 */
  cashValue?: number;
  notes?: string;
};
