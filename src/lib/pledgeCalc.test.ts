import { describe, it, expect } from 'vitest';
import {
  computePledgeRatios,
  computeCollateralByPlatform,
  getPledgeAlertLevel,
  buildReportPledgeRatios,
  simulatePledge,
  simulatePortfolio,
  repaymentForTargetRatio,
  collateralForTargetRatio,
  pledgeCallPrices,
} from './pledgeCalc';
import type { PledgeItem, StockItem, StockQuote } from '../types';

const pledges: PledgeItem[] = [
  { id: 's1', name: '借款A', protocol: '元大', amount: 1000000, value: 1000000, apy: 2.5 },
];
const stocks: StockItem[] = [
  { id: 'st1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, platform: '元大' },
];
const quotes: Record<string, StockQuote> = { '2330.TW': { price: 1500, changePercent: 0, currency: 'TWD' } };

describe('computePledgeRatios', () => {
  it('依平台分組計算維持率(擔保品市值/借款金額 * 100)', () => {
    const result = computePledgeRatios(pledges, stocks, quotes, 32);
    expect(result).toEqual([{ platform: '元大', ratio: 150, borrowValue: 1000000, collateralValue: 1500000 }]);
  });

  it('無借款項目時回傳空陣列', () => {
    expect(computePledgeRatios([], stocks, quotes, 32)).toEqual([]);
  });

  it('USD 計價股票的擔保品市值會換算成台幣', () => {
    const usdStock: StockItem[] = [{ id: 'st2', symbol: 'AAPL', shares: 100, avgCost: 150, collateralShares: 100, platform: '元大' }];
    const usdQuotes: Record<string, StockQuote> = { AAPL: { price: 200, changePercent: 0, currency: 'USD' } };
    const result = computePledgeRatios(pledges, usdStock, usdQuotes, 32);
    expect(result[0].collateralValue).toBe(200 * 100 * 32);
  });
});

describe('computeCollateralByPlatform', () => {
  const quotes: Record<string, StockQuote> = {
    '2330.TW': { price: 1000, changePercent: 0, currency: 'TWD' },
    AAPL: { price: 200, changePercent: 0, currency: 'USD' },
  };

  it('依平台加總擔保品市值,USD 換算台幣', () => {
    const stocks: StockItem[] = [
      { id: '1', symbol: '2330.TW', shares: 2000, avgCost: 0, collateralShares: 1000, platform: '元大' },
      { id: '2', symbol: 'AAPL', shares: 10, avgCost: 0, collateralShares: 10, platform: ' 元大 ' },
    ];
    expect(computeCollateralByPlatform(stocks, quotes, 32)).toEqual({ 元大: 1000 * 1000 + 200 * 10 * 32 });
  });

  it('擔保股數超過持股數時以持股數為上限(例如 CSV 匯入的錯誤資料)', () => {
    const stocks: StockItem[] = [
      { id: '1', symbol: '2330.TW', shares: 1000, avgCost: 0, collateralShares: 5000, platform: '元大' },
    ];
    expect(computeCollateralByPlatform(stocks, quotes, 32)).toEqual({ 元大: 1000 * 1000 });
  });

  it('沒有報價或沒有擔保股數的股票不計入', () => {
    const stocks: StockItem[] = [
      { id: '1', symbol: 'NOQUOTE', shares: 1000, avgCost: 0, collateralShares: 1000, platform: '元大' },
      { id: '2', symbol: '2330.TW', shares: 1000, avgCost: 0, platform: '元大' },
    ];
    expect(computeCollateralByPlatform(stocks, quotes, 32)).toEqual({});
  });
});

describe('getPledgeAlertLevel', () => {
  it('維持率 < 130%(追繳線)回傳 danger', () => {
    expect(getPledgeAlertLevel([{ platform: 'A', ratio: 120, borrowValue: 100, collateralValue: 120 }]))
      .toEqual({ level: 'danger', platform: 'A', ratio: 120 });
  });

  it('130% <= 維持率 < 166%(警戒線)回傳 warning,與畫面/報表/模擬器同一套門檻', () => {
    expect(getPledgeAlertLevel([{ platform: 'A', ratio: 150, borrowValue: 100, collateralValue: 150 }]))
      .toEqual({ level: 'warning', platform: 'A', ratio: 150 });
  });

  it('維持率 >= 166% 回傳 null', () => {
    expect(getPledgeAlertLevel([{ platform: 'A', ratio: 170, borrowValue: 100, collateralValue: 170 }])).toBeNull();
    expect(getPledgeAlertLevel([{ platform: 'A', ratio: 250, borrowValue: 100, collateralValue: 250 }])).toBeNull();
  });

  it('未設定擔保品(市值 0)的平台被忽略,不會遮蔽其他平台的警示', () => {
    expect(getPledgeAlertLevel([
      { platform: '未設定', ratio: 0, borrowValue: 100, collateralValue: 0 },
      { platform: 'B', ratio: 150, borrowValue: 100, collateralValue: 150 },
    ])).toEqual({ level: 'warning', platform: 'B', ratio: 150 });
  });

  it('沒有任何借款 > 0 的平台時回傳 null', () => {
    expect(getPledgeAlertLevel([{ platform: 'A', ratio: 0, borrowValue: 0, collateralValue: 0 }])).toBeNull();
  });

  it('借款 > 0 但擔保品市值 0(無報價)時 ratio 為 0,不應誤觸發 danger', () => {
    expect(getPledgeAlertLevel([{ platform: 'A', ratio: 0, borrowValue: 100, collateralValue: 0 }])).toBeNull();
  });

  it('多平台時取維持率最低者', () => {
    const result = getPledgeAlertLevel([
      { platform: 'A', ratio: 180, borrowValue: 100, collateralValue: 180 },
      { platform: 'B', ratio: 120, borrowValue: 100, collateralValue: 120 },
    ]);
    expect(result).toEqual({ level: 'danger', platform: 'B', ratio: 120 });
  });
});

describe('buildReportPledgeRatios', () => {
  it('沒有擔保品市值(未設定或無報價)不算危險,也沒有追繳缺口', () => {
    const [r] = buildReportPledgeRatios([{ platform: 'A', ratio: 0, borrowValue: 1000000, collateralValue: 0 }]);
    expect(r).toMatchObject({ isRed: false, isYellow: false, shortage: 0 });
  });

  it('維持率 < 130% 標記 isRed,並計算追繳缺口 shortage', () => {
    const [r] = buildReportPledgeRatios([{ platform: 'A', ratio: 100, borrowValue: 1000000, collateralValue: 1000000 }]);
    expect(r.isRed).toBe(true);
    expect(r.isYellow).toBe(false);
    expect(r.shortage).toBe(Math.round(1000000 * 1.3 - 1000000));
  });

  it('130% <= 維持率 < 166% 標記 isYellow', () => {
    const [r] = buildReportPledgeRatios([{ platform: 'A', ratio: 150, borrowValue: 1000000, collateralValue: 1500000 }]);
    expect(r.isYellow).toBe(true);
    expect(r.isRed).toBe(false);
  });

  it('維持率 >= 166% 兩者皆 false,並計算安全緩衝 buffer', () => {
    const [r] = buildReportPledgeRatios([{ platform: 'A', ratio: 200, borrowValue: 1000000, collateralValue: 2000000 }]);
    expect(r.isRed).toBe(false);
    expect(r.isYellow).toBe(false);
    expect(r.buffer).toBe(Math.round(2000000 - 1000000 * 1.3));
  });
});

describe('simulatePledge', () => {
  it('無任何調整時等於現況維持率', () => {
    const r = simulatePledge(1_500_000, 1_000_000);
    expect(r.ratio).toBe(150);
    expect(r.status).toBe('warn');
    expect(r.isCleared).toBe(false);
  });

  it('手動還款會降低借款餘額並拉高維持率', () => {
    const r = simulatePledge(1_500_000, 1_000_000, { repayAmount: 200_000 });
    expect(r.borrowValue).toBe(800_000);
    expect(r.ratio).toBeCloseTo(187.5);
    expect(r.status).toBe('safe');
  });

  it('還款金額超過借款餘額時以還清處理', () => {
    const r = simulatePledge(1_500_000, 1_000_000, { repayAmount: 9_999_999 });
    expect(r.isCleared).toBe(true);
    expect(r.borrowValue).toBe(0);
    expect(r.ratio).toBe(0);
    expect(r.status).toBe('safe');
  });

  it('補繳擔保品在跌幅之後才計入', () => {
    const r = simulatePledge(1_000_000, 1_000_000, { dropPct: 50, addCollateral: 300_000 });
    expect(r.collateralValue).toBe(800_000);
    expect(r.ratio).toBe(80);
  });

  it('跌幅、還款、補繳可同時作用', () => {
    const r = simulatePledge(2_000_000, 1_000_000, { dropPct: 30, repayAmount: 300_000, addCollateral: 100_000 });
    expect(r.collateralValue).toBe(1_500_000);
    expect(r.borrowValue).toBe(700_000);
    expect(r.ratio).toBeCloseTo(214.29, 1);
  });

  it('跌幅低於追繳線時回傳 danger 與缺口', () => {
    const r = simulatePledge(1_300_000, 1_000_000, { dropPct: 20 });
    expect(r.ratio).toBe(104);
    expect(r.status).toBe('danger');
    expect(r.shortage).toBe(260_000);
  });

  it('負數還款與負數補繳視為 0', () => {
    const r = simulatePledge(1_500_000, 1_000_000, { repayAmount: -500_000, addCollateral: -500_000 });
    expect(r.ratio).toBe(150);
  });
});

describe('repaymentForTargetRatio / collateralForTargetRatio', () => {
  it('回推達到目標維持率所需的還款金額', () => {
    expect(repaymentForTargetRatio(1_500_000, 1_000_000, 200)).toBe(250_000);
  });

  it('已達目標時還款需求為 0', () => {
    expect(repaymentForTargetRatio(2_500_000, 1_000_000, 200)).toBe(0);
  });

  it('回推達到目標維持率所需補繳的擔保品市值', () => {
    expect(collateralForTargetRatio(1_500_000, 1_000_000, 200)).toBe(500_000);
  });

  it('無借款時兩者皆為 0', () => {
    expect(repaymentForTargetRatio(1_000_000, 0, 200)).toBe(0);
    expect(collateralForTargetRatio(1_000_000, 0, 200)).toBe(0);
  });
});

describe('simulatePortfolio', () => {
  const accounts = [
    { platform: '元大', collateralValue: 2_000_000, borrowValue: 1_000_000 },
    { platform: '永豐', collateralValue: 1_400_000, borrowValue: 1_000_000 },
  ];

  it('共同跌幅下逐一算出各帳戶維持率', () => {
    const r = simulatePortfolio(accounts, 30);
    expect(r.accounts.map(a => Math.round(a.after.ratio))).toEqual([140, 98]);
    expect(r.breached).toEqual(['永豐']);
    expect(r.worst?.platform).toBe('永豐');
  });

  it('合併維持率以所有帳戶加總計算', () => {
    const r = simulatePortfolio(accounts, 30);
    expect(r.total.before.ratio).toBe(170);
    expect(r.total.after.ratio).toBe(119);
  });

  it('合計缺口只累加落入追繳區的帳戶', () => {
    const r = simulatePortfolio(accounts, 30);
    expect(r.totalShortage).toBe(1_300_000 - 980_000);
  });

  it('可針對個別平台加上還款與補繳', () => {
    const r = simulatePortfolio(accounts, 30, { 永豐: { repayAmount: 400_000 } });
    const sinopac = r.accounts.find(a => a.platform === '永豐')!;
    expect(sinopac.after.borrowValue).toBe(600_000);
    expect(Math.round(sinopac.after.ratio)).toBe(163);
    expect(r.breached).toEqual([]);
  });

  it('個別平台補繳擔保品:計入該帳戶與合併維持率,也反映在距追繳', () => {
    const r = simulatePortfolio(accounts, 30, { 永豐: { addCollateral: 300_000 } });
    const sinopac = r.accounts.find(a => a.platform === '永豐')!;
    // 1.4M 跌 30% = 980,000,再補繳 300,000 → 1,280,000 / 1,000,000
    expect(sinopac.after.ratio).toBe(128);
    expect(r.total.after.collateralValue).toBe(1_400_000 + 980_000 + 300_000);
    // 距追繳:(1.4M + 0.3M - 1.3M) / 1.4M
    expect(sinopac.dropPctToCall).toBeCloseTo(28.57, 1);
  });

  it('沒有借款的帳戶不納入模擬', () => {
    const r = simulatePortfolio([...accounts, { platform: '空帳戶', collateralValue: 500_000, borrowValue: 0 }], 10);
    expect(r.accounts.map(a => a.platform)).toEqual(['元大', '永豐']);
  });

  it('個別帳戶還款超過其借款時,合併維持率只扣除該帳戶的借款(不會被高估)', () => {
    const r = simulatePortfolio(accounts, 0, { 元大: { repayAmount: 5_000_000 } });
    expect(r.accounts.find(a => a.platform === '元大')!.after.isCleared).toBe(true);
    expect(r.total.after.borrowValue).toBe(1_000_000);
    expect(r.total.after.isCleared).toBe(false);
    expect(r.total.after.ratio).toBe(340);
  });

  it('距追繳的跌幅會反映手動還款', () => {
    const r = simulatePortfolio(accounts, 0, { 永豐: { repayAmount: 400_000 } });
    const sinopac = r.accounts.find(a => a.platform === '永豐')!;
    // 借款 600,000 → 追繳線 780,000;擔保品 1,400,000 還能跌 (1.4M - 0.78M) / 1.4M
    expect(sinopac.dropPctToCall).toBeCloseTo(44.29, 1);
  });

  it('已還清的帳戶距追繳為 100%(不會被追繳)', () => {
    const r = simulatePortfolio(accounts, 0, { 永豐: { repayAmount: 1_000_000 } });
    expect(r.accounts.find(a => a.platform === '永豐')!.dropPctToCall).toBe(100);
  });

  it('有借款但未設定擔保品的帳戶不納入模擬,另外列在 unconfigured', () => {
    const r = simulatePortfolio([...accounts, { platform: '未設定', collateralValue: 0, borrowValue: 500_000 }], 10);
    expect(r.accounts.map(a => a.platform)).toEqual(['元大', '永豐']);
    expect(r.unconfigured).toEqual(['未設定']);
    expect(r.breached).not.toContain('未設定');
  });

  it('無帳戶時回傳空結果', () => {
    const r = simulatePortfolio([], 20);
    expect(r.accounts).toEqual([]);
    expect(r.worst).toBeNull();
    expect(r.total.after.isCleared).toBe(true);
  });
});

describe('pledgeCallPrices', () => {
  const held = (o: Partial<StockItem>): StockItem =>
    ({ id: Math.random().toString(), symbol: '0050.TW', shares: 10_000, avgCost: 0, collateralShares: 10_000, platform: '元大', ...o });
  const q: Record<string, StockQuote> = {
    '0050.TW': { price: 100, changePercent: 0, currency: 'TWD' },
    '2330.TW': { price: 500, changePercent: 0, currency: 'TWD' },
  };

  it('單檔:算出還能跌幾 % 與碰到追繳線的股價', () => {
    // 擔保品 100 萬、借 50 萬:追繳線 65 萬 → 跌 35%、65 元
    const r = pledgeCallPrices('元大', 500_000, [held({})], q, 32)!;
    expect(r.dropPct).toBeCloseTo(35);
    expect(r.holdings).toEqual([{ symbol: '0050.TW', price: 100, callPrice: expect.closeTo(65) }]);
  });

  it('多檔以相同跌幅計算;同代號分筆合併成一列,只看這個平台', () => {
    const r = pledgeCallPrices('元大', 1_000_000, [
      held({ shares: 5_000, collateralShares: 5_000 }), held({ shares: 5_000, collateralShares: 5_000 }),
      held({ symbol: '2330.TW', shares: 2_000, collateralShares: 2_000 }),
      held({ platform: '永豐' }),
    ], q, 32)!;
    // 擔保品 200 萬、追繳線 130 萬 → 跌 35%
    expect(r.dropPct).toBeCloseTo(35);
    expect(r.holdings.map(h => [h.symbol, Math.round(h.callPrice)])).toEqual([['0050.TW', 65], ['2330.TW', 325]]);
  });

  it('已低於追繳線、沒有借款或沒有擔保品時不提供', () => {
    expect(pledgeCallPrices('元大', 900_000, [held({})], q, 32)).toBeNull();
    expect(pledgeCallPrices('元大', 0, [held({})], q, 32)).toBeNull();
    expect(pledgeCallPrices('元大', 500_000, [held({ collateralShares: 0 })], q, 32)).toBeNull();
  });
});

describe('擔保品暫時查不到報價', () => {
  const held = (symbol: string, avgCost: number): StockItem =>
    ({ id: symbol, symbol, shares: 1_000, avgCost, collateralShares: 1_000, platform: '元大' });
  const pledge = (value: number) => [{ id: 'p', name: '借款', protocol: '元大', amount: value, value, apy: 2.5 } as PledgeItem];
  const q: Record<string, StockQuote> = { '0050.TW': { price: 1_000, changePercent: 0, currency: 'TWD' } };

  it('缺報價的以成本估計後仍安全時,不發警示(避免誤報追繳)', () => {
    // 有報價 100 萬、缺報價的成本 100 萬,借 100 萬:只看有報價的是 100%(誤報),實際約 200%
    const ratios = computePledgeRatios(pledge(1_000_000), [held('0050.TW', 1), held('2330.TW', 1_000_000)], q, 32);
    expect(ratios[0]).toMatchObject({ unquoted: ['2330.TW'], ratio: expect.closeTo(200), collateralValue: 2_000_000 });
    expect(getPledgeAlertLevel(ratios)).toBeNull();
  });

  it('缺報價的以成本估計後仍低於追繳線時,照樣警示', () => {
    const ratios = computePledgeRatios(pledge(1_000_000), [held('0050.TW', 1), held('2330.TW', 100_000)], q, 32);
    expect(getPledgeAlertLevel(ratios)).toEqual({ level: 'danger', platform: '元大', ratio: expect.closeTo(110) });
  });

  it('負債頁的擔保品市值與警示用同一個數字', () => {
    const stocks = [held('0050.TW', 1), held('2330.TW', 100_000)];
    expect(computeCollateralByPlatform(stocks, q, 32)['元大']).toBe(computePledgeRatios(pledge(1), stocks, q, 32)[0].collateralValue);
  });

  it('整個平台都沒有報價時不估計,也不發警示', () => {
    const ratios = computePledgeRatios(pledge(1_000_000), [held('2330.TW', 100_000)], q, 32);
    expect(ratios[0]).toMatchObject({ ratio: 0, collateralValue: 0, unquoted: ['2330.TW'] });
    expect(getPledgeAlertLevel(ratios)).toBeNull();
  });

  it('擔保品不完整時不提供追繳價', () => {
    expect(pledgeCallPrices('元大', 500_000, [held('0050.TW', 1), held('2330.TW', 100_000)], q, 32)).toBeNull();
  });

  it('報價都有時沒有 unquoted', () => {
    expect(computePledgeRatios(pledge(1_000_000), [held('0050.TW', 1)], q, 32)[0].unquoted).toBeUndefined();
  });
});
