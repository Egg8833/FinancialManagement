import { describe, it, expect, vi } from 'vitest';
import { buildBackup, applyBackup, BACKUP_VERSION, BACKUP_SKIPPED_STATE_KEYS, type ApplyBackupSetters, type BuildBackupInput } from './backup';
import { APP_STATE_KEYS } from './appStateKeys';

const baseInput: BuildBackupInput = {
  assets: [{ id: 'a1', title: '流動', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [{ id: 'i1', name: '現金', amount: 100 }] }],
  liabilities: [{ id: 'l1', name: '信用卡', description: '', amount: 50, updatedAt: '', icon: 'creditCard' }],
  snapshots: [{ id: 's1', date: '2026-07-18', totalAssets: 100, totalLiabilities: 50, netWorth: 50 }],
  stakingItems: [],
  loans: [],
  stockItems: [],
  soldStocks: [{ id: 'sold1', symbol: 'AAPL', platform: '', shares: 1, avgCost: 1, collateralShares: 0, soldDate: '2026-01-01', soldPrice: 2, soldShares: 1 } as unknown as BuildBackupInput['soldStocks'][number]],
  monthlyRecords: {},
  cashflowTemplate: { income: [], expense: [] },
  annualEntries: [],
  borrowingLimits: {},
  customCategories: ['自訂分類'],
  userName: '小明',
  userEmail: 'a@b.com',
};

function makeSetters(): ApplyBackupSetters {
  return {
    replaceAssets: vi.fn().mockResolvedValue(undefined),
    replaceLiabilities: vi.fn().mockResolvedValue(undefined),
    replaceSnapshots: vi.fn().mockResolvedValue(undefined),
    setPledgeItems: vi.fn(),
    setLoans: vi.fn(),
    setStockItems: vi.fn(),
    setSoldStocks: vi.fn(),
    setMonthlyRecords: vi.fn(),
    setCashflowTemplate: vi.fn(),
    setAnnualEntries: vi.fn(),
    setBorrowingLimits: vi.fn(),
    setCustomCategories: vi.fn(),
    setFxRates: vi.fn(),
    setUserName: vi.fn(),
    setUserEmail: vi.fn(),
  };
}

describe('buildBackup', () => {
  it('附上 version 與 exportedAt，並保留所有輸入欄位（含 soldStocks）', () => {
    const backup = buildBackup(baseInput);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(typeof backup.exportedAt).toBe('string');
    expect(backup.soldStocks).toEqual(baseInput.soldStocks);
    expect(backup.customCategories).toEqual(['自訂分類']);
    expect(backup.userName).toBe('小明');
  });
});

describe('applyBackup', () => {
  it('round-trip：build 產生的備份可完整套用回所有欄位', async () => {
    const backup = buildBackup(baseInput);
    const setters = makeSetters();
    const { hasCloudFailure } = await applyBackup(backup as unknown as Record<string, unknown>, setters);

    expect(hasCloudFailure).toBe(false);
    expect(setters.replaceAssets).toHaveBeenCalledWith(backup.assets);
    expect(setters.replaceLiabilities).toHaveBeenCalledWith(backup.liabilities);
    expect(setters.replaceSnapshots).toHaveBeenCalledWith(backup.snapshots);
    expect(setters.setSoldStocks).toHaveBeenCalledWith(backup.soldStocks);
    expect(setters.setCustomCategories).toHaveBeenCalledWith(backup.customCategories);
    expect(setters.setUserName).toHaveBeenCalledWith('小明');
    expect(setters.setUserEmail).toHaveBeenCalledWith('a@b.com');
  });

  it('雲端寫入失敗時回報 hasCloudFailure', async () => {
    const backup = buildBackup(baseInput);
    const setters = makeSetters();
    vi.mocked(setters.replaceAssets).mockRejectedValue(new Error('網路錯誤'));

    const { hasCloudFailure } = await applyBackup(backup as unknown as Record<string, unknown>, setters);
    expect(hasCloudFailure).toBe(true);
  });

  it('allowIdentityOverride: false 時不覆寫姓名/信箱（登入 Google 帳號情境）', async () => {
    const backup = buildBackup(baseInput);
    const setters = makeSetters();
    await applyBackup(backup as unknown as Record<string, unknown>, setters, { allowIdentityOverride: false });

    expect(setters.setUserName).not.toHaveBeenCalled();
    expect(setters.setUserEmail).not.toHaveBeenCalled();
    // 非身分欄位仍正常套用
  });

  it('不再支援舊版 incomeItems/expenseItems 格式:沒有 cashflowTemplate 時不動收支範本', async () => {
    const setters = makeSetters();
    await applyBackup({
      assets: [],
      incomeItems: [{ id: 'inc1', name: '薪資', amount: 50000 }],
      expenseItems: [{ id: 'exp1', name: '房租', amount: 15000 }],
    }, setters);

    expect(setters.setCashflowTemplate).not.toHaveBeenCalled();
  });

  it('缺漏或型別錯誤的欄位不會呼叫對應 setter，也不會拋錯', async () => {
    const setters = makeSetters();
    const { hasCloudFailure } = await applyBackup({ assets: 'not-an-array', fxRates: 'not-an-object' }, setters);

    expect(hasCloudFailure).toBe(false);
    expect(setters.replaceAssets).not.toHaveBeenCalled();
    expect(setters.setFxRates).not.toHaveBeenCalled();
  });
});

describe('backup v2 欄位', () => {
  it('還原財務目標、股利紀錄、預算、FIRE、人生事件與通知設定', async () => {
    const setters = {
      ...makeSetters(),
      setGoals: vi.fn(), setDividendRecords: vi.fn(), setCategoryBudgets: vi.fn(),
      setFireSettings: vi.fn(), setLifeEvents: vi.fn(), setReportSchedule: vi.fn(),
      setDividendReminder: vi.fn(), setPriceAlertEmail: vi.fn(),
    };
    const fire = { currentAge: 30 };
    await applyBackup({
      version: 2, assets: [],
      goals: [{ id: 'g1' }], dividendRecords: [{ id: 'd1' }], categoryBudgets: { 餐飲: 5000 },
      fireSettings: fire, lifeEvents: [], reportSchedule: 'weekly',
      dividendReminder: true, priceAlertEmail: false,
    }, setters);
    expect(setters.setGoals).toHaveBeenCalledWith([{ id: 'g1' }]);
    expect(setters.setDividendRecords).toHaveBeenCalledWith([{ id: 'd1' }]);
    expect(setters.setCategoryBudgets).toHaveBeenCalledWith({ 餐飲: 5000 });
    expect(setters.setFireSettings).toHaveBeenCalledWith(fire);
    expect(setters.setLifeEvents).toHaveBeenCalledWith([]);
    expect(setters.setReportSchedule).toHaveBeenCalledWith('weekly');
    expect(setters.setDividendReminder).toHaveBeenCalledWith(true);
    expect(setters.setPriceAlertEmail).toHaveBeenCalledWith(false);
  });

  it('v1 備份沒有新欄位時不動現有設定;不合法的值略過', async () => {
    const setters = { ...makeSetters(), setGoals: vi.fn(), setReportSchedule: vi.fn(), setCategoryBudgets: vi.fn() };
    await applyBackup({ version: 1, assets: [], reportSchedule: 'daily', categoryBudgets: [1] }, setters);
    expect(setters.setGoals).not.toHaveBeenCalled();
    expect(setters.setReportSchedule).not.toHaveBeenCalled();
    expect(setters.setCategoryBudgets).not.toHaveBeenCalled();
  });

  it('isBackupLike 辨識備份檔', async () => {
    const { isBackupLike } = await import('./backup');
    expect(isBackupLike({ version: 1, assets: [] })).toBe(true);
    expect(isBackupLike({ version: 1 })).toBe(false);
    expect(isBackupLike({ assets: [] })).toBe(false);
    expect(isBackupLike([])).toBe(false);
    expect(isBackupLike(null)).toBe(false);
  });

  it('匯出時版本為 3', () => {
    expect(BACKUP_VERSION).toBe(3);
    expect(buildBackup(baseInput).version).toBe(3);
  });

  it('v3 欄位:信用卡、保單、繳費提醒、匯率', async () => {
    const setCreditCards = vi.fn();
    const setInsurancePolicies = vi.fn();
    const setBillReminder = vi.fn();
    const setFxRates = vi.fn();
    const card = { id: 'c1', name: '卡', bank: '', statementDay: 5, dueDay: 20, billAmount: 0 };
    await applyBackup(
      { version: 3, assets: [], creditCards: [card], insurancePolicies: [], billReminder: true, fxRates: { JPY: 0.2 } },
      { ...makeSetters(), setCreditCards, setInsurancePolicies, setBillReminder, setFxRates },
    );
    expect(setCreditCards).toHaveBeenCalledWith([card]);
    expect(setInsurancePolicies).toHaveBeenCalledWith([]);
    expect(setBillReminder).toHaveBeenCalledWith(true);
    expect(setFxRates).toHaveBeenCalledWith({ JPY: 0.2 });
  });

  it('舊版備份只有 usdToTwd:補進匯率表的美元;已有美元時以匯率表為準', async () => {
    const setFxRates = vi.fn();
    await applyBackup({ assets: [], usdToTwd: 30.5 }, { ...makeSetters(), setFxRates });
    expect(setFxRates).toHaveBeenCalledWith({ USD: 30.5 });

    const setFxRates2 = vi.fn();
    await applyBackup({ assets: [], usdToTwd: 30.5, fxRates: { USD: 31, JPY: 0.2 } }, { ...makeSetters(), setFxRates: setFxRates2 });
    expect(setFxRates2).toHaveBeenCalledWith({ USD: 31, JPY: 0.2 });
  });
});

describe('備份完整性(防止新增資料卻漏了備份)', () => {
  // Required<>:BuildBackupInput 新增欄位時,這裡沒補就編譯失敗
  const fullInput: Required<BuildBackupInput> = {
    ...baseInput,
    stakingItems: [{ id: 'p1' } as never],
    loans: [{ id: 'loan1' } as never],
    stockItems: [{ id: 'st1' } as never],
    monthlyRecords: { '2026-01': {} as never },
    cashflowTemplate: { income: [{ id: 'in1' } as never], expense: [] },
    annualEntries: [{ id: 'ae1' } as never],
    borrowingLimits: { 'b1': 100 },
    goals: [{ id: 'g1' } as never],
    dividendRecords: [{ id: 'd1' } as never],
    categoryBudgets: { 餐飲: 5000 },
    fireSettings: { age: 30 } as never,
    lifeEvents: [{ id: 'le1' } as never],
    reportSchedule: 'weekly',
    dividendReminder: true,
    priceAlertEmail: true,
    creditCards: [{ id: 'cc1' } as never],
    insurancePolicies: [{ id: 'ip1' } as never],
    billReminder: true,
    fxRates: { USD: 32 },
    fxAutoUpdate: false,
  };

  /** 備份欄位 → 還原時呼叫的 setter 名稱 */
  const setterFor = (field: string): keyof ApplyBackupSetters => ({
    assets: 'replaceAssets', liabilities: 'replaceLiabilities', snapshots: 'replaceSnapshots', stakingItems: 'setPledgeItems',
  } as Record<string, keyof ApplyBackupSetters>)[field] ?? (`set${field[0].toUpperCase()}${field.slice(1)}` as keyof ApplyBackupSetters);

  it('每個欄位匯出後都能原樣還原', async () => {
    const setters = Object.fromEntries(
      (Object.keys(fullInput)).map(f => [setterFor(f), vi.fn().mockResolvedValue(undefined)]),
    ) as unknown as Required<ApplyBackupSetters>;
    await applyBackup(buildBackup(fullInput) as unknown as Record<string, unknown>, setters);
    for (const [field, value] of Object.entries(fullInput)) {
      expect(setters[setterFor(field)], `${field} 沒有還原`).toHaveBeenCalledWith(value);
    }
  });

  it('雲端同步的每個鍵都在備份裡,不備份的必須明列原因', () => {
    const fields = new Set(Object.keys(fullInput));
    const missing = APP_STATE_KEYS.filter(k => !fields.has(k) && !(k in BACKUP_SKIPPED_STATE_KEYS));
    expect(missing).toEqual([]);
    // 明列不備份的鍵也必須真的存在,避免清單過期
    for (const k of Object.keys(BACKUP_SKIPPED_STATE_KEYS)) expect(APP_STATE_KEYS).toContain(k);
  });
});
