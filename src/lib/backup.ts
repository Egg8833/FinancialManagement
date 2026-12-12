import type {
  AssetCategory, LiabilityItem, AssetSnapshot, PledgeItem, LoanItem,
  StockItem, SoldStockItem, MonthRecord, CashflowTemplate, AnnualEntry,
  FinancialGoal, DividendRecord, FireSettings, LifeEvent, CreditCard, InsurancePolicy,
} from '../types';
import { withLegacyUsd, type FxRates } from './fx';

/**
 * v2:加入財務目標、股利紀錄、類別預算、FIRE 設定、人生事件與通知設定。
 * v3:加入信用卡、保單、繳費提醒與外幣匯率。新增欄位皆為選填,舊版備份仍可匯入。
 */
export const BACKUP_VERSION = 3;

export type ReportSchedule = 'none' | 'weekly' | 'monthly';

export interface BackupData {
  version: number;
  exportedAt: string;
  assets: AssetCategory[];
  liabilities: LiabilityItem[];
  snapshots: AssetSnapshot[];
  stakingItems: PledgeItem[];
  loans: LoanItem[];
  stockItems: StockItem[];
  soldStocks: SoldStockItem[];
  monthlyRecords: Record<string, MonthRecord>;
  cashflowTemplate: CashflowTemplate;
  annualEntries: AnnualEntry[];
  borrowingLimits: Record<string, number>;
  customCategories: string[];
  userName: string;
  userEmail: string;
  goals?: FinancialGoal[];
  dividendRecords?: DividendRecord[];
  categoryBudgets?: Record<string, number>;
  fireSettings?: FireSettings;
  lifeEvents?: LifeEvent[];
  reportSchedule?: ReportSchedule;
  dividendReminder?: boolean;
  priceAlertEmail?: boolean;
  creditCards?: CreditCard[];
  insurancePolicies?: InsurancePolicy[];
  billReminder?: boolean;
  fxRates?: FxRates;
  fxAutoUpdate?: boolean;
}

export type BuildBackupInput = Omit<BackupData, 'version' | 'exportedAt'>;

/**
 * 雲端同步、但刻意不放進備份的鍵與原因。新增雲端鍵時要嘛加進備份,要嘛列在這裡
 * (backup.test.ts 會檢查,避免新資料沒被備份)。
 */
export const BACKUP_SKIPPED_STATE_KEYS: Record<string, string> = {
  fxUpdatedAt: '匯率更新時間,還原後會重新抓',
  lastReportSent: '報告寄送去重紀錄,還原舊值會重寄或漏寄',
  pledgeAlertLastSent: '質押提醒去重紀錄',
  dividendReminderSent: '伺服器排程的去重紀錄',
  priceAlertSent: '伺服器排程的去重紀錄',
  billReminderSent: '伺服器排程的去重紀錄',
};

export function buildBackup(input: BuildBackupInput): BackupData {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    ...input,
  };
}

/** 是否像本站匯出的備份檔(有版本號,且至少含資產或負債陣列) */
export function isBackupLike(data: unknown): data is Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const d = data as Record<string, unknown>;
  return typeof d.version === 'number' && (Array.isArray(d.assets) || Array.isArray(d.liabilities));
}

export interface ApplyBackupSetters {
  replaceAssets: (v: AssetCategory[]) => Promise<void>;
  replaceLiabilities: (v: LiabilityItem[]) => Promise<void>;
  replaceSnapshots: (v: AssetSnapshot[]) => Promise<void>;
  setPledgeItems: (v: PledgeItem[]) => void;
  setLoans: (v: LoanItem[]) => void;
  setStockItems: (v: StockItem[]) => void;
  setSoldStocks: (v: SoldStockItem[]) => void;
  setMonthlyRecords: (v: Record<string, MonthRecord>) => void;
  setCashflowTemplate: (v: CashflowTemplate) => void;
  setAnnualEntries: (v: AnnualEntry[]) => void;
  setBorrowingLimits: (v: Record<string, number>) => void;
  setCustomCategories: (v: string[]) => void;
  setUserName: (v: string) => void;
  setUserEmail: (v: string) => void;
  setGoals?: (v: FinancialGoal[]) => void;
  setDividendRecords?: (v: DividendRecord[]) => void;
  setCategoryBudgets?: (v: Record<string, number>) => void;
  setFireSettings?: (v: FireSettings) => void;
  setLifeEvents?: (v: LifeEvent[]) => void;
  setReportSchedule?: (v: ReportSchedule) => void;
  setDividendReminder?: (v: boolean) => void;
  setPriceAlertEmail?: (v: boolean) => void;
  setCreditCards?: (v: CreditCard[]) => void;
  setInsurancePolicies?: (v: InsurancePolicy[]) => void;
  setBillReminder?: (v: boolean) => void;
  setFxRates?: (v: FxRates) => void;
  setFxAutoUpdate?: (v: boolean) => void;
}

export interface ApplyBackupOptions {
  /** 登入 Google 帳號時姓名/信箱以帳號為準，備份檔內容不應覆寫（預設 true） */
  allowIdentityOverride?: boolean;
}

export interface ApplyBackupResult {
  hasCloudFailure: boolean;
}

const isArray = Array.isArray;
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * 套用一份已 JSON.parse 的備份物件（未知結構，需逐欄位防呆）。
 * 資產／負債／快照為雲端網域，非同步寫入並以 Promise.allSettled 統計是否有失敗；
 * 其餘欄位皆為本機 localStorage 網域，同步寫入。
 */
export async function applyBackup(
  data: Record<string, unknown>,
  setters: ApplyBackupSetters,
  options: ApplyBackupOptions = {},
): Promise<ApplyBackupResult> {
  const { allowIdentityOverride = true } = options;
  const cloudWrites: Promise<void>[] = [];

  if (isArray(data.assets))      cloudWrites.push(setters.replaceAssets(data.assets as AssetCategory[]));
  if (isArray(data.liabilities)) cloudWrites.push(setters.replaceLiabilities(data.liabilities as LiabilityItem[]));
  if (isArray(data.snapshots))   cloudWrites.push(setters.replaceSnapshots(data.snapshots as AssetSnapshot[]));

  if (isArray(data.stakingItems)) setters.setPledgeItems(data.stakingItems as PledgeItem[]);
  if (isArray(data.loans))        setters.setLoans(data.loans as LoanItem[]);
  if (isArray(data.stockItems))   setters.setStockItems(data.stockItems as StockItem[]);
  if (isArray(data.soldStocks))   setters.setSoldStocks(data.soldStocks as SoldStockItem[]);
  if (isPlainObject(data.monthlyRecords)) {
    setters.setMonthlyRecords(data.monthlyRecords as Record<string, MonthRecord>);
  }
  if (isPlainObject(data.cashflowTemplate)) {
    setters.setCashflowTemplate(data.cashflowTemplate as CashflowTemplate);
  }
  if (isArray(data.annualEntries)) setters.setAnnualEntries(data.annualEntries as AnnualEntry[]);
  if (isPlainObject(data.borrowingLimits)) setters.setBorrowingLimits(data.borrowingLimits as Record<string, number>);
  if (isArray(data.customCategories)) setters.setCustomCategories(data.customCategories as string[]);

  // v2 欄位:舊版備份沒有這些欄位時維持現狀
  if (isArray(data.goals)) setters.setGoals?.(data.goals as FinancialGoal[]);
  if (isArray(data.dividendRecords)) setters.setDividendRecords?.(data.dividendRecords as DividendRecord[]);
  if (isPlainObject(data.categoryBudgets)) setters.setCategoryBudgets?.(data.categoryBudgets as Record<string, number>);
  if (isPlainObject(data.fireSettings)) setters.setFireSettings?.(data.fireSettings as FireSettings);
  if (isArray(data.lifeEvents)) setters.setLifeEvents?.(data.lifeEvents as LifeEvent[]);
  if (data.reportSchedule === 'none' || data.reportSchedule === 'weekly' || data.reportSchedule === 'monthly') {
    setters.setReportSchedule?.(data.reportSchedule);
  }
  if (typeof data.dividendReminder === 'boolean') setters.setDividendReminder?.(data.dividendReminder);
  if (typeof data.priceAlertEmail === 'boolean') setters.setPriceAlertEmail?.(data.priceAlertEmail);

  // v3 欄位
  if (isArray(data.creditCards)) setters.setCreditCards?.(data.creditCards as CreditCard[]);
  if (isArray(data.insurancePolicies)) setters.setInsurancePolicies?.(data.insurancePolicies as InsurancePolicy[]);
  if (typeof data.billReminder === 'boolean') setters.setBillReminder?.(data.billReminder);
  {
    // 舊版備份的美元匯率存在 usdToTwd 欄位;匯率表沒有美元時補進去
    const rates = isPlainObject(data.fxRates) ? (data.fxRates as FxRates) : {};
    const merged = withLegacyUsd(rates, data.usdToTwd);
    if (isPlainObject(data.fxRates) || merged !== rates) setters.setFxRates?.(merged);
  }
  if (typeof data.fxAutoUpdate === 'boolean') setters.setFxAutoUpdate?.(data.fxAutoUpdate);

  if (allowIdentityOverride) {
    if (typeof data.userName === 'string' && data.userName) setters.setUserName(data.userName);
    if (typeof data.userEmail === 'string' && data.userEmail) setters.setUserEmail(data.userEmail);
  }

  const results = await Promise.allSettled(cloudWrites);
  return { hasCloudFailure: results.some(r => r.status === 'rejected') };
}
