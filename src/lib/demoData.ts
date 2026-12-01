import type {
  AssetCategory, AssetSnapshot, FinancialGoal, LiabilityItem, LoanItem, StakingItem, StockItem, CashFlowItem,
} from '../types';

/**
 * 新手體驗用的範例 / 範本資料（純資料與純函式，不碰 storage）。
 *
 * 範例資料以「人設」為單位，資產、負債、股票、貸款、質押、收支、目標全部互相對得起來，
 * 所有日期都依「今天」動態產生，避免範例一進站就出現逾期 / 到期提醒。
 */

// ─── 識別範例資料 ─────────────────────────────────────────────────────────────

/** 舊版範例使用的 id（已存在於既有訪客的 localStorage） */
const LEGACY_DEMO_IDS = new Set(['in1', 'ex1', 'ex2', 'st1', 'st2', 'loan1', 'loan2', 's1', 's2', 's3', 's4']);

/** 新版範例項目一律使用 demo- 前綴；舊版範例 id 也一併視為範例 */
export function isDemoId(id: string): boolean {
  return id.startsWith('demo-') || LEGACY_DEMO_IDS.has(id);
}

/** 首頁以「流動資金中含 id 為 l1 的項目」判斷是否仍為範例資料（所有人設都保留 l1） */
export function isDemoAssets(assets: AssetCategory[]): boolean {
  return assets.some(cat => cat.items.some(item => item.id === 'l1'));
}

// ─── 範本 ─────────────────────────────────────────────────────────────────────

/** 常用資產類別範本：讓使用者一鍵建立空白分類，再自行填入金額 */
export const ASSET_CATEGORY_TEMPLATES: Omit<AssetCategory, 'updatedAt'>[] = [
  {
    id: 'liquid', title: '流動資金', description: '現金、活存、定存與數位支付',
    colorClass: 'bg-emerald-400', bgClass: 'bg-emerald-50', items: [],
  },
  {
    id: 'investment', title: '投資', description: '基金、加密貨幣等（股票頁持股會自動加總到這裡）',
    colorClass: 'bg-indigo-500', bgClass: 'bg-indigo-50', items: [],
  },
  {
    id: 'fixed', title: '固定資產', description: '房地產與車輛（以目前市價估算）',
    colorClass: 'bg-blue-500', bgClass: 'bg-blue-50', items: [],
  },
  {
    id: 'receivable', title: '應收款', description: '借出款項、勞退等未來可領回的資金',
    colorClass: 'bg-sky-400', bgClass: 'bg-sky-50', items: [],
  },
];

/** 財務目標快速範本 */
export type GoalTemplate = Pick<FinancialGoal, 'name' | 'icon' | 'color'> & {
  hint: string;
  /** 依每月支出估算建議目標金額；無支出資料時用 fallback */
  suggestTarget: (monthlyExpense: number) => number;
};

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    name: '緊急預備金', icon: 'emergency', color: '#10b981',
    hint: '6 個月生活費',
    suggestTarget: exp => roundTo10k(exp > 0 ? exp * 6 : 300000),
  },
  {
    name: '購屋頭期款', icon: 'home', color: '#6366f1',
    hint: '房價 2～3 成',
    suggestTarget: () => 3000000,
  },
  {
    name: '出國旅遊基金', icon: 'travel', color: '#f59e0b',
    hint: '一年一次小旅行',
    suggestTarget: () => 100000,
  },
];

// ─── 共用小工具 ───────────────────────────────────────────────────────────────

function roundTo10k(n: number): number {
  return Math.max(10000, Math.round(n / 10000) * 10000);
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 本息平均攤還的每月應繳金額 */
export function annuityPayment(principal: number, annualRatePct: number, periods: number): number {
  if (periods <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return Math.round(principal / periods);
  return Math.round((principal * r) / (1 - Math.pow(1 + r, -periods)));
}

/** 下一個「每月 paymentDay 號」且晚於今天的日期 */
export function nextPaymentDateFrom(today: Date, paymentDay: number): string {
  const thisMonth = new Date(today.getFullYear(), today.getMonth(), paymentDay);
  const d = thisMonth > today ? thisMonth : new Date(today.getFullYear(), today.getMonth() + 1, paymentDay);
  return toDateStr(d);
}

function monthsAgo(today: Date, n: number): string {
  return toDateStr(new Date(today.getFullYear(), today.getMonth() - n, Math.min(today.getDate(), 28)));
}

function installment(
  today: Date,
  input: { id: string; name: string; bank: string; principal: number; rate: number; originalPeriods: number; remainingPeriods: number; paymentDay: number },
): LoanItem {
  const monthlyPayment = annuityPayment(input.principal, input.rate, input.remainingPeriods);
  return {
    id: input.id, name: input.name, bank: input.bank,
    principal: input.principal, initialPrincipal: input.principal,
    interestRate: input.rate, monthlyPayment, paymentDay: input.paymentDay,
    remainingPeriods: input.remainingPeriods, originalPeriods: input.originalPeriods,
    loanType: 'installment', nextPaymentDate: nextPaymentDateFrom(today, input.paymentDay),
  };
}

const cat = (
  tpl: (typeof ASSET_CATEGORY_TEMPLATES)[number],
  items: AssetCategory['items'],
): AssetCategory => ({ ...tpl, updatedAt: '剛剛', items });

const [LIQUID, INVESTMENT, FIXED, RECEIVABLE] = ASSET_CATEGORY_TEMPLATES;

const inc = (id: string, name: string, amount: number): CashFlowItem =>
  ({ id: `demo-in-${id}`, name, amount, category: 'General', isRecurring: true });
const exp = (id: string, name: string, amount: number, customCategory: string): CashFlowItem =>
  ({ id: `demo-ex-${id}`, name, amount, category: 'General', isRecurring: true, customCategory });

// ─── 範例人設 ─────────────────────────────────────────────────────────────────

export type DemoPersonaKey = 'starter' | 'family' | 'investor';

/** 注意：StockItem.avgCost 是「總買入成本」（原幣別），不是每股均價 */
export interface DemoDataset {
  assets: AssetCategory[];
  liabilities: LiabilityItem[];
  stocks: StockItem[];
  loans: LoanItem[];
  staking: StakingItem[];
  cashflow: { income: CashFlowItem[]; expense: CashFlowItem[] };
  goals: FinancialGoal[];
}

export interface DemoPersona {
  key: DemoPersonaKey;
  label: string;
  emoji: string;
  summary: string;
  build: (today: Date) => DemoDataset;
}

/** 首頁資產 / 負債的預設（雙薪家庭），為靜態資料，可安全做 JSON 比對 */
const FAMILY_ASSETS: AssetCategory[] = [
  cat(LIQUID, [
    { id: 'l1', name: '薪轉帳戶活存', amount: 280000 },
    { id: 'l2', name: '數位帳戶（高利活存）', amount: 150000 },
    { id: 'l3', name: '一年期定存', amount: 200000 },
    { id: 'l4', name: '美元外幣存款', amount: 96000 },
    { id: 'l5', name: '電子支付餘額', amount: 8000 },
  ]),
  cat(INVESTMENT, [
    { id: 'i1', name: '全球股票型基金', amount: 120000 },
    { id: 'i2', name: '加密貨幣', amount: 60000 },
    { id: 'i3', name: '儲蓄險保單價值', amount: 150000 },
  ]),
  cat(FIXED, [
    { id: 'f1', name: '自用住宅', amount: 9800000 },
    { id: 'f2', name: '自用車', amount: 450000 },
  ]),
  cat(RECEIVABLE, [
    { id: 'r1', name: '朋友借款', amount: 50000 },
    { id: 'r2', name: '勞退個人專戶', amount: 320000 },
  ]),
];

const FAMILY_LIABILITIES: LiabilityItem[] = [
  { id: 'li2', name: '信用卡款', description: '本月未出帳', amount: 32000, updatedAt: '剛剛', icon: 'creditCard' },
];

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    key: 'starter',
    label: '小資新鮮人',
    emoji: '🌱',
    summary: '工作 2 年、租屋、定期定額 ETF、還有學貸',
    build: today => ({
      assets: [
        cat(LIQUID, [
          { id: 'l1', name: '薪轉帳戶活存', amount: 95000 },
          { id: 'l2', name: '數位帳戶（高利活存）', amount: 60000 },
          { id: 'l3', name: '電子支付餘額', amount: 3000 },
        ]),
        cat(INVESTMENT, [{ id: 'i1', name: '加密貨幣', amount: 15000 }]),
        cat(FIXED, []),
        cat(RECEIVABLE, [{ id: 'r1', name: '勞退個人專戶', amount: 48000 }]),
      ],
      liabilities: [
        { id: 'li1', name: '信用卡款', description: '本月未出帳', amount: 12000, updatedAt: '剛剛', icon: 'creditCard' },
      ],
      stocks: [
        { id: 'demo-st-0050', symbol: '0050.TW', shares: 1200, avgCost: 57600, platform: '國泰', sector: '其他', purchaseDate: monthsAgo(today, 18) },
      ],
      loans: [
        installment(today, { id: 'demo-loan-student', name: '就學貸款', bank: '台灣銀行', principal: 220000, rate: 1.775, originalPeriods: 96, remainingPeriods: 80, paymentDay: 5 }),
      ],
      staking: [],
      cashflow: {
        income: [inc('salary', '薪資收入', 42000)],
        expense: [
          exp('rent', '房租', 12000, '房租'),
          exp('food', '伙食費', 9000, '餐飲'),
          exp('transport', '交通（月票）', 1200, '交通'),
          exp('fun', '娛樂與社交', 3000, '娛樂'),
          exp('phone', '手機網路費', 900, '其他'),
          exp('etf', '定期定額 0050', 5000, '其他'),
        ],
      },
      goals: [
        { id: 'demo-goal-emergency', name: '緊急預備金', targetAmount: 180000, currentAmount: 0, color: '#10b981', icon: 'emergency', linkedAssetItemIds: ['l2'] },
      ],
    }),
  },
  {
    key: 'family',
    label: '雙薪家庭',
    emoji: '🏡',
    summary: '有房有車、房貸車貸、存股與保險',
    build: today => ({
      assets: FAMILY_ASSETS,
      liabilities: FAMILY_LIABILITIES,
      stocks: [
        { id: 'demo-st-2330', symbol: '2330.TW', shares: 200, avgCost: 124000, platform: '元大', sector: '科技', purchaseDate: monthsAgo(today, 30) },
        { id: 'demo-st-0050', symbol: '0050.TW', shares: 3000, avgCost: 126000, platform: '元大', sector: '其他', purchaseDate: monthsAgo(today, 24) },
        { id: 'demo-st-aapl', symbol: 'AAPL', shares: 15, avgCost: 2550, platform: '複委託', sector: '科技', purchaseDate: monthsAgo(today, 20) },
      ],
      loans: [
        installment(today, { id: 'demo-loan-house', name: '房屋貸款', bank: '土地銀行', principal: 6800000, rate: 2.185, originalPeriods: 360, remainingPeriods: 300, paymentDay: 10 }),
        installment(today, { id: 'demo-loan-car', name: '汽車貸款', bank: '中國信託', principal: 180000, rate: 3.5, originalPeriods: 60, remainingPeriods: 24, paymentDay: 20 }),
      ],
      staking: [
        { id: 'demo-stk-usdt', name: 'USDT 活存', protocol: '交易所理財', amount: 2000, value: 64000, apy: 5, stakingType: 'earn', borrowDate: monthsAgo(today, 6) },
      ],
      cashflow: {
        income: [inc('salary', '薪資（本人）', 58000), inc('salary2', '薪資（配偶）', 46000)],
        expense: [
          exp('food', '家庭伙食', 18000, '餐飲'),
          exp('transport', '油錢與停車', 5000, '交通'),
          exp('insurance', '保險費', 6000, '其他'),
          exp('kids', '育兒與教育', 8000, '其他'),
          exp('utility', '水電瓦斯網路', 3500, '其他'),
          exp('fun', '家庭娛樂', 4000, '娛樂'),
        ],
      },
      goals: [
        { id: 'demo-goal-emergency', name: '緊急預備金', targetAmount: 300000, currentAmount: 0, color: '#10b981', icon: 'emergency', linkedAssetItemIds: ['l3'] },
      ],
    }),
  },
  {
    key: 'investor',
    label: '積極投資族',
    emoji: '📈',
    summary: '台美股、股票質押、加密貨幣理財',
    build: today => ({
      assets: [
        cat(LIQUID, [
          { id: 'l1', name: '薪轉帳戶活存', amount: 320000 },
          { id: 'l2', name: '美元外幣存款', amount: 220000 },
        ]),
        cat(INVESTMENT, [
          { id: 'i1', name: '加密貨幣（現貨）', amount: 380000 },
          { id: 'i2', name: '債券 ETF', amount: 150000 },
        ]),
        cat(FIXED, []),
        cat(RECEIVABLE, [{ id: 'r1', name: '勞退個人專戶', amount: 260000 }]),
      ],
      liabilities: [
        { id: 'li1', name: '信用卡款', description: '本月未出帳', amount: 25000, updatedAt: '剛剛', icon: 'creditCard' },
      ],
      stocks: [
        { id: 'demo-st-2330', symbol: '2330.TW', shares: 2000, avgCost: 1160000, platform: '元大', collateralShares: 1000, sector: '科技', purchaseDate: monthsAgo(today, 36) },
        { id: 'demo-st-0050', symbol: '0050.TW', shares: 5000, avgCost: 225000, platform: '元大', sector: '其他', purchaseDate: monthsAgo(today, 24) },
        { id: 'demo-st-voo', symbol: 'VOO', shares: 30, avgCost: 12900, platform: '複委託', sector: '其他', purchaseDate: monthsAgo(today, 18) },
        { id: 'demo-st-nvda', symbol: 'NVDA', shares: 40, avgCost: 4800, platform: '複委託', sector: '科技', purchaseDate: monthsAgo(today, 12) },
      ],
      loans: [],
      staking: [
        { id: 'demo-stk-usdt', name: 'USDT 活存', protocol: '交易所理財', amount: 15000, value: 480000, apy: 6, stakingType: 'earn', borrowDate: monthsAgo(today, 10) },
        { id: 'demo-stk-pledge', name: '股票質押借款', protocol: '元大', amount: 200000, value: 200000, apy: 2.6, stakingType: 'borrow', borrowDate: monthsAgo(today, 4), repayDate: monthsAgo(today, -8) },
      ],
      cashflow: {
        income: [inc('salary', '薪資收入', 95000)],
        expense: [
          exp('rent', '房租', 22000, '房租'),
          exp('food', '伙食費', 15000, '餐飲'),
          exp('transport', '交通', 3000, '交通'),
          exp('fun', '娛樂與旅遊', 6000, '娛樂'),
          exp('insurance', '保險費', 3000, '其他'),
        ],
      },
      goals: [
        { id: 'demo-goal-fire', name: '提早退休基金', targetAmount: 20000000, currentAmount: 3500000, color: '#6366f1', icon: 'retirement' },
      ],
    }),
  },
];

export const DEFAULT_DEMO_PERSONA: DemoPersonaKey = 'family';

export function getDemoPersona(key: DemoPersonaKey): DemoPersona {
  return DEMO_PERSONAS.find(p => p.key === key) ?? DEMO_PERSONAS.find(p => p.key === DEFAULT_DEMO_PERSONA)!;
}

export function buildDemoDataset(key: DemoPersonaKey = DEFAULT_DEMO_PERSONA, today: Date = new Date()): DemoDataset {
  return getDemoPersona(key).build(today);
}

/** 訪客首次進站的預設資料（雙薪家庭）。資產 / 負債為靜態，可供 JSON 比對 */
export const DEFAULT_DEMO_ASSETS = FAMILY_ASSETS;
export const DEFAULT_DEMO_LIABILITIES = FAMILY_LIABILITIES;

/** 所有人設的資產 / 負債（用於辨識本機資料是否仍是未修改的範例） */
export function allDemoAssetSets(): { assets: AssetCategory[]; liabilities: LiabilityItem[] }[] {
  const today = new Date();
  return DEMO_PERSONAS.map(p => {
    const d = p.build(today);
    return { assets: d.assets, liabilities: d.liabilities };
  });
}

// ─── 範例趨勢 ─────────────────────────────────────────────────────────────────

/**
 * 以目前的資產數字往回推，產生「僅供預覽」的歷史快照（不會寫入任何儲存）。
 * 每月約成長 1.2%，帶一點起伏讓曲線看起來自然；最後一筆等於目前值。
 */
export function buildPreviewSnapshots(
  current: { totalAssets: number; totalLiabilities: number },
  today: Date = new Date(),
  months = 6,
): AssetSnapshot[] {
  const wiggle = [0, 0.006, -0.004, 0.008, -0.002, 0.004, -0.006, 0.003, 0.001, -0.003, 0.005, 0];
  const result: AssetSnapshot[] = [];
  for (let i = months; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, Math.min(today.getDate(), 28));
    const factor = i === 0 ? 1 : Math.pow(1 / 1.012, i) * (1 + wiggle[i % wiggle.length]);
    const totalAssets = Math.round(current.totalAssets * factor);
    // 負債隨時間緩慢下降（往回推則較高）
    const totalLiabilities = Math.round(current.totalLiabilities * (1 + 0.008 * i));
    result.push({
      id: `preview-${i}`,
      date: toDateStr(i === 0 ? today : d),
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
    });
  }
  return result;
}

/** 依目前資產判斷是哪一個範例人設（使用者改過範例內容則回傳 null） */
export function detectDemoPersona(assets: AssetCategory[]): DemoPersona | null {
  const json = JSON.stringify(assets);
  const today = new Date();
  return DEMO_PERSONAS.find(p => JSON.stringify(p.build(today).assets) === json) ?? null;
}

// ─── 舊版範例（2026-12 以前）與一次性更新 ───────────────────────────────────────

const LEGACY_ASSETS: AssetCategory[] = [
  {
    id: 'liquid', title: '流動資金', description: '現金、存款與數位支付',
    colorClass: 'bg-emerald-400', bgClass: 'bg-emerald-50', updatedAt: '剛剛',
    items: [
      { id: 'l1', name: '銀行活存', amount: 300000 },
      { id: 'l2', name: '支付寶', amount: 150000 },
      { id: 'l3', name: 'Paypal', amount: 124000 },
    ],
  },
  {
    id: 'investment', title: '投資', description: '股票、加密貨幣、基金',
    colorClass: 'bg-indigo-500', bgClass: 'bg-indigo-50', updatedAt: '剛剛',
    items: [
      { id: 'i1', name: '加密貨幣', amount: 150000 },
      { id: 'i2', name: '台股基金', amount: 100000 },
      { id: 'i3', name: '海外股票', amount: 88200 },
    ],
  },
  {
    id: 'fixed', title: '固定資產', description: '房地產與車輛',
    colorClass: 'bg-blue-500', bgClass: 'bg-blue-50', updatedAt: '剛剛',
    items: [
      { id: 'f1', name: '自用住宅', amount: 1200000 },
      { id: 'f2', name: 'Honda Civic', amount: 320000 },
    ],
  },
  {
    id: 'receivable', title: '應收款', description: '借款等應收帳款',
    colorClass: 'bg-sky-400', bgClass: 'bg-sky-50', updatedAt: '剛剛',
    items: [{ id: 'r1', name: '朋友借款', amount: 120000 }],
  },
];

const LEGACY_LIABILITIES: LiabilityItem[] = [
  { id: 'li1', name: '房貸', description: '剩餘本金', amount: 1000000, updatedAt: '剛剛', icon: 'building' },
  { id: 'li2', name: '信用卡款', description: '本月未出帳', amount: 80000, updatedAt: '剛剛', icon: 'creditCard' },
];

/** 舊版訪客預設資料（已寫入既有訪客的 localStorage；日期寫死，現已過期） */
export const LEGACY_DEMO = {
  assets: LEGACY_ASSETS,
  liabilities: LEGACY_LIABILITIES,
  stocks: [
    { id: 'st1', symbol: '2330.TW', shares: 2000, avgCost: 600 },
    { id: 'st2', symbol: 'AAPL', shares: 100, avgCost: 150 },
  ] as StockItem[],
  loans: [
    { id: 'loan1', name: '信貸A', bank: '樂天', principal: 800000, initialPrincipal: 800000, interestRate: 2.08, monthlyPayment: 10242, paymentDay: 11, remainingPeriods: 68, loanType: 'installment', originalPeriods: 84, nextPaymentDate: '2026-05-11' },
    { id: 'loan2', name: '信貸B', bank: '王道', principal: 550000, initialPrincipal: 550000, interestRate: 3.20, monthlyPayment: 7274, paymentDay: 15, remainingPeriods: 70, loanType: 'installment', originalPeriods: 70 },
  ] as LoanItem[],
  staking: [
    { id: 's1', name: 'ETH 2.0 質押', protocol: 'Lido', amount: 15.5, value: 1550000, apy: 3.4, stakingType: 'borrow', borrowDate: '2024-01-15', repayDate: '2025-01-15' },
    { id: 's2', name: 'USDT 活存', protocol: 'Binance Earn', amount: 20000, value: 640000, apy: 6.5, stakingType: 'earn', borrowDate: '2024-02-01' },
    { id: 's3', name: '質押借款A', protocol: '元大', amount: 3734000, value: 3734000, apy: 2.58, stakingType: 'borrow' },
    { id: 's4', name: '質押借款B', protocol: '元大', amount: 126000, value: 126000, apy: 2.85, stakingType: 'borrow' },
  ] as StakingItem[],
  cashflow: {
    income: [{ id: 'in1', name: '薪資收入', amount: 80000, category: 'Salary', isRecurring: true }],
    expense: [
      { id: 'ex1', name: '房租', amount: 20000, category: 'Housing', isRecurring: true },
      { id: 'ex2', name: '伙食費', amount: 15000, category: 'Food', isRecurring: true },
    ],
  } as { income: CashFlowItem[]; expense: CashFlowItem[] },
};

export interface DemoSnapshotOfDomains {
  assets: AssetCategory[];
  liabilities: LiabilityItem[];
  stocks: StockItem[];
  loans: LoanItem[];
  staking: StakingItem[];
  cashflow: { income: CashFlowItem[]; expense: CashFlowItem[] };
}

export type LegacyMigrationPlan =
  | { kind: 'none' }
  | { kind: 'full' }
  | { kind: 'partial'; loans?: LoanItem[]; staking?: StakingItem[] };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * 既有訪客若仍是「完全沒改過的舊版範例」：
 *  - 六個網域全都沒改 → 整套換成新版範例（full）
 *  - 否則只修正日期：舊範例貸款的繳款日、舊範例質押的到期日改為今天之後，
 *    避免一直跳「繳款到期」「-600 天後到期」提醒（partial）
 * 使用者改過的資料一律不動。
 */
export function planLegacyDemoMigration(cur: DemoSnapshotOfDomains, today: Date = new Date()): LegacyMigrationPlan {
  const pristine = {
    assets: same(cur.assets, LEGACY_DEMO.assets),
    liabilities: same(cur.liabilities, LEGACY_DEMO.liabilities),
    stocks: same(cur.stocks, LEGACY_DEMO.stocks),
    loans: same(cur.loans, LEGACY_DEMO.loans),
    staking: same(cur.staking, LEGACY_DEMO.staking),
    cashflow: same(cur.cashflow, LEGACY_DEMO.cashflow),
  };
  if (Object.values(pristine).every(Boolean)) return { kind: 'full' };

  const plan: { kind: 'partial'; loans?: LoanItem[]; staking?: StakingItem[] } = { kind: 'partial' };
  if (pristine.loans) {
    plan.loans = cur.loans.map(l => (l.nextPaymentDate ? { ...l, nextPaymentDate: nextPaymentDateFrom(today, l.paymentDay) } : l));
  }
  if (pristine.staking) {
    plan.staking = cur.staking.map(s => (s.repayDate ? { ...s, repayDate: monthsAgo(today, -12) } : s));
  }
  return plan.loans || plan.staking ? plan : { kind: 'none' };
}
