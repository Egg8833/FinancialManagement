import { describe, it, expect } from 'vitest';
import {
  parseStocks, parseAssets, parseCashflow, CSV_TEMPLATES,
  validRowsOf, mergeImportedStocks, appendImportedAssets, splitImportedCashflow,
  addFixedToMonth,
} from './importParse';
import type { AssetCategory, StockItem } from '../types';

/** 把 CSV 範本字串轉成 sheet_to_json({ header: 1 }) 的格式 */
const csv = (text: string) => text.trim().split('\n').map(line => line.split(','));

describe('parseStocks', () => {
  it('解析官方範本', () => {
    const r = parseStocks(csv(CSV_TEMPLATES.stocks));
    expect(r.validCount).toBe(2);
    expect(r.invalidCount).toBe(0);
    const first = r.rows[0];
    expect(first.valid && first.data).toMatchObject({
      symbol: '2330.TW', shares: 2000, avgCost: 1_200_000, platform: '元大',
      collateralShares: 500, sector: '科技', purchaseDate: '2023-01-15',
    });
  });

  const only = (rows: unknown[][]) => validRowsOf(parseStocks(rows))[0];

  it('平均成本是每股價格,存成總成本(每股 × 股數)', () => {
    expect(only([['h'], ['AAPL', '', '10', '150.5']]).avgCost).toBe(1505);
  });

  it('有「總成本」欄時直接採用,不再乘股數', () => {
    expect(only([['代號', '股數', '總成本'], ['2330.TW', '2000', '1200000']]).avgCost).toBe(1_200_000);
  });

  it('依標題列對應欄位,欄位順序可以不同', () => {
    const d = only([['券商', '股票代號', '成交均價（元）', '持有股數'], ['元大', '2330', '600', '1000']]);
    expect(d).toMatchObject({ platform: '元大', symbol: '2330.TW', shares: 1000, avgCost: 600_000 });
  });

  it('台股代號沒有 .TW 時自動補上,美股不動', () => {
    const r = parseStocks([['h'], ['2330', '', '1', '1'], ['00679b', '', '1', '1'], ['aapl', '', '1', '1'], ['6488.TWO', '', '1', '1']]);
    expect(validRowsOf(r).map(d => d.symbol)).toEqual(['2330.TW', '00679B.TW', 'AAPL', '6488.TWO']);
  });

  it('ETF 代號被 Excel 去掉開頭的 0 時補回來', () => {
    const r = parseStocks([['h'], [50, '', 1, 1], [878, '', 1, 1]]);
    expect(validRowsOf(r).map(d => d.symbol)).toEqual(['0050.TW', '00878.TW']);
  });

  it('代號含有中文等無法辨識的字元時為無效列', () => {
    const r = parseStocks([['h'], ['台積電', '', '1', '1']]);
    expect(r.rows.map(x => !x.valid && x.reason)).toEqual(['代號格式錯誤']);
  });

  it('數字可含千分位與貨幣符號', () => {
    expect(only([['h'], ['2330', '', '1,000', '$1,050']])).toMatchObject({ shares: 1000, avgCost: 1_050_000 });
  });

  it('購買日期接受斜線與 Excel 日期序號,無法辨識時留空', () => {
    const r = parseStocks([['h'],
      ['AAPL', '', 1, 1, '', '', '', '', '2023/1/5'],
      ['MSFT', '', 1, 1, '', '', '', '', 44941],
      ['TSLA', '', 1, 1, '', '', '', '', '去年'],
      ['NVDA', '', 1, 1, '', '', '', '', '2023-02-31'],
    ]);
    expect(validRowsOf(r).map(d => d.purchaseDate)).toEqual(['2023-01-05', '2023-01-15', undefined, undefined]);
  });

  it('擔保股數不可超過持股數', () => {
    const r = parseStocks([['h'], ['2330.TW', '', '1000', '500', '', '5000']]);
    const row = r.rows[0];
    expect(row.valid && row.data.collateralShares).toBe(1000);
  });

  it('代號空白或股數錯誤為無效列,並附原因', () => {
    const r = parseStocks([['h'], ['', '', '100', '1'], ['AAPL', '', 'abc', '1'], ['MSFT', '', '-5', '1']]);
    expect(r.validCount).toBe(0);
    expect(r.rows.map(x => !x.valid && x.reason)).toEqual(['代號為必填', '股數格式錯誤', '股數格式錯誤']);
  });

  it('忽略空白列;不認得的產業視為未設定', () => {
    const r = parseStocks([['h'], ['', '', ''], ['AAPL', '', '10', '1500', '', '', '亂填']]);
    expect(r.rows).toHaveLength(1);
    const row = r.rows[0];
    expect(row.valid && row.data.sector).toBeUndefined();
  });

  it('接受數字型儲存格(Excel 會給 number)', () => {
    const r = parseStocks([['h'], ['AAPL', '', 10, 1500]]);
    expect(r.validCount).toBe(1);
  });
});

describe('parseAssets', () => {
  const categories = [{ id: 'c1', title: '流動資金' }] as AssetCategory[];

  it('對應到既有類別', () => {
    const r = parseAssets([['h'], ['流動資金', '活存', '300000']], categories);
    const row = r.rows[0];
    expect(row.valid && row.data).toEqual({ categoryId: 'c1', categoryTitle: '流動資金', item: { name: '活存', amount: 300000 } });
  });

  it('類別不存在或金額錯誤為無效列', () => {
    const r = parseAssets([['h'], ['不存在', 'x', '1'], ['流動資金', 'x', '-1'], ['流動資金', '', '1']], categories);
    expect(r.rows.map(x => !x.valid && x.reason)).toEqual(['類別「不存在」不存在', '金額格式錯誤', '名稱為必填']);
  });
});

describe('parseCashflow', () => {
  it('解析官方範本', () => {
    expect(parseCashflow(csv(CSV_TEMPLATES.income), 'income').validCount).toBe(2);
    expect(parseCashflow(csv(CSV_TEMPLATES.expense), 'expense').validCount).toBe(2);
  });

  it('金額可含千分位', () => {
    const row = parseCashflow([['h'], ['income', '薪資', '50,000']], 'income').rows[0];
    expect(row.valid && row.data.amount).toBe(50000);
  });

  it('類型不符為無效列', () => {
    const r = parseCashflow(csv(CSV_TEMPLATES.income), 'expense');
    expect(r.validCount).toBe(0);
  });

  it('欄數不足的列不會丟錯,週期性預設為 true', () => {
    const r = parseCashflow([['h'], ['income', '薪資', '50000']], 'income');
    const row = r.rows[0];
    expect(row.valid && row.data).toEqual({ name: '薪資', amount: 50000, category: '', isRecurring: true });
  });

  it('週期性填 false 時為非週期', () => {
    const r = parseCashflow([['h'], ['expense', '旅遊', '30000', 'Travel', 'FALSE']], 'expense');
    const row = r.rows[0];
    expect(row.valid && row.data.isRecurring).toBe(false);
  });
});

describe('套用匯入結果', () => {
  const seqId = () => { let n = 0; return () => `new-${++n}`; };

  it('validRowsOf 只取有效列', () => {
    const r = parseStocks([['代號', '股數', '平均成本'], ['2330.TW', '1000', '600'], ['', 'abc', '']]);
    expect(validRowsOf(r).map(d => d.symbol)).toEqual(['2330.TW']);
  });

  it('mergeImportedStocks:既有代號只更新股數與成本,新代號新增', () => {
    const prev: StockItem[] = [{ id: 's1', symbol: '2330.TW', shares: 1, avgCost: 1, platform: '元大', notes: '保留' }];
    const next = mergeImportedStocks(prev, [
      { symbol: '2330.TW', shares: 2000, avgCost: 1_200_000 },
      { symbol: 'AAPL', shares: 5, avgCost: 900 },
    ], seqId());
    expect(next[0]).toEqual({ id: 's1', symbol: '2330.TW', shares: 2000, avgCost: 1_200_000, platform: '元大', notes: '保留' });
    expect(next[1]).toEqual({ id: 'new-1', symbol: 'AAPL', shares: 5, avgCost: 900 });
    expect(prev[0].shares).toBe(1); // 不改動原陣列
  });

  it('同一檔股票在不同證券戶時分開保存', () => {
    const next = mergeImportedStocks([], [
      { symbol: '2330.TW', shares: 1000, avgCost: 600_000, platform: '元大' },
      { symbol: '2330.TW', shares: 2000, avgCost: 1_400_000, platform: '國泰' },
    ], seqId());
    expect(next.map(s => [s.platform, s.shares, s.avgCost])).toEqual([['元大', 1000, 600_000], ['國泰', 2000, 1_400_000]]);
  });

  it('既有持股只更新同一證券戶,重複匯入同一份檔案結果不變', () => {
    const prev: StockItem[] = [
      { id: 'a', symbol: '2330.TW', shares: 1, avgCost: 1, platform: '元大' },
      { id: 'b', symbol: '2330.TW', shares: 5, avgCost: 5, platform: '國泰' },
    ];
    const rows = [{ symbol: '2330.TW', shares: 2000, avgCost: 1_400_000, platform: '國泰' }];
    const once = mergeImportedStocks(prev, rows, seqId());
    expect(once.map(s => [s.id, s.shares])).toEqual([['a', 1], ['b', 2000]]);
    expect(mergeImportedStocks(once, rows, seqId())).toEqual(once);
  });

  it('既有持股沒填證券戶時,補上證券戶而不是多出一筆', () => {
    const prev: StockItem[] = [{ id: 'a', symbol: '2330.TW', shares: 1, avgCost: 1 }];
    const next = mergeImportedStocks(prev, [{ symbol: '2330.TW', shares: 2000, avgCost: 1_400_000, platform: '國泰' }], seqId());
    expect(next).toEqual([{ id: 'a', symbol: '2330.TW', shares: 2000, avgCost: 1_400_000, platform: '國泰' }]);
  });

  it('舊版匯入留下的「2330」(沒有 .TW)重新匯入時修正代號,不會多出一筆', () => {
    const prev: StockItem[] = [{ id: 'a', symbol: '2330', shares: 2000, avgCost: 600, platform: '元大' }];
    const next = mergeImportedStocks(prev, [{ symbol: '2330.TW', shares: 2000, avgCost: 1_200_000, platform: '元大' }], seqId());
    expect(next).toEqual([{ id: 'a', symbol: '2330.TW', shares: 2000, avgCost: 1_200_000, platform: '元大' }]);
  });

  it('檔案沒填證券戶,而同代號已在多家證券戶時,新增一筆而不覆蓋任何一家', () => {
    const prev: StockItem[] = [
      { id: 'a', symbol: '2330.TW', shares: 1, avgCost: 1, platform: '元大' },
      { id: 'b', symbol: '2330.TW', shares: 5, avgCost: 5, platform: '國泰' },
    ];
    const next = mergeImportedStocks(prev, [{ symbol: '2330.TW', shares: 9, avgCost: 9 }], seqId());
    expect(next.map(s => s.shares)).toEqual([1, 5, 9]);
  });

  it('檔案內同代號同證券戶的多列(分批買進)加總,購買日取最早', () => {
    const next = mergeImportedStocks([], [
      { symbol: '0050.TW', shares: 1000, avgCost: 100_000, collateralShares: 1000, purchaseDate: '2024-05-01' },
      { symbol: '0050.TW', shares: 2000, avgCost: 300_000, purchaseDate: '2023-05-01' },
    ], seqId());
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ shares: 3000, avgCost: 400_000, collateralShares: 1000, purchaseDate: '2023-05-01' });
  });

  it('appendImportedAssets:加到對應類別最後,其他類別維持原物件', () => {
    const cash = { id: 'cash', title: '現金', description: '', colorClass: '', bgClass: '', items: [{ id: 'i1', name: '錢包', amount: 100 }] } as AssetCategory;
    const other = { ...cash, id: 'other', items: [] } as AssetCategory;
    const next = appendImportedAssets([cash, other], [
      { categoryId: 'cash', categoryTitle: '現金', item: { name: '存款', amount: 5000 } },
    ], seqId(), '2026-12-10T00:00:00.000Z');
    // 新項目記錄匯入時間:類別本身很久沒更新時,剛匯入的項目不會馬上被提醒
    expect(next[0].items).toEqual([
      { id: 'i1', name: '錢包', amount: 100 },
      { id: 'new-1', name: '存款', amount: 5000, updatedAt: '2026-12-10T00:00:00.000Z' },
    ]);
    expect(next[1]).toBe(other);
  });
});

describe('依標題列匯入收支', () => {
  it('認得常見記帳表的欄位名稱,不需要「類型」欄', () => {
    const r = parseCashflow([['項目', '金額', '分類'], ['房租', '22,000', '居住']], 'expense');
    expect(validRowsOf(r)).toEqual([{ name: '房租', amount: 22_000, category: '居住', isRecurring: true }]);
  });

  it('有日期欄時帶出日期,之後存成當月的單筆收支', () => {
    const r = parseCashflow([['日期', '項目', '支出'], ['2026/12/1', '早餐', '80']], 'expense');
    expect(validRowsOf(r)).toEqual([{ name: '早餐', amount: 80, category: '', isRecurring: false, date: '2026-12-01' }]);
    expect(splitImportedCashflow(validRowsOf(r), 'expense')).toEqual({
      fixed: [], oneTime: [{ year: 2026, month: 12, name: '早餐', amount: 80, category: 'one_time_expense' }],
    });
  });

  it('同時有收入與支出欄時,只取對應的那一欄並略過空白', () => {
    const rows = [['日期', '摘要', '支出', '收入'], ['2026-12-01', '加油', '1200', ''], ['2026-12-05', '薪水', '', '50000']];
    expect(validRowsOf(parseCashflow(rows, 'expense')).map(d => d.name)).toEqual(['加油']);
    expect(validRowsOf(parseCashflow(rows, 'income')).map(d => d.amount)).toEqual([50_000]);
    expect(parseCashflow(rows, 'expense').invalidCount).toBe(0);
  });

  it('日期看不懂時說明原因,不會悄悄當成每月固定項目', () => {
    const r = parseCashflow([['日期', '項目', '金額'], ['昨天', '早餐', '80']], 'expense');
    expect(r.rows.map(x => !x.valid && x.reason)).toEqual(['日期格式錯誤']);
  });

  it('範本的類型可寫中文,寫錯時用中文說明', () => {
    const r = parseCashflow([['類型', '名稱', '金額'], ['支出', '房租', '1'], ['income', '薪水', '1']], 'expense');
    expect(r.validCount).toBe(1);
    expect(r.rows.filter(x => !x.valid).map(x => !x.valid && x.reason)).toEqual(['這一列是收入，不是支出']);
  });

  it('找不到名稱或金額欄時,指出缺哪一欄', () => {
    expect(() => parseCashflow([['甲', '乙'], ['早餐', '80']], 'expense')).toThrow('找不到「名稱」和「金額」欄');
    expect(() => parseCashflow([['項目', '乙'], ['早餐', '80']], 'expense')).toThrow('找不到「金額」欄');
  });
});

describe('依標題列匯入資產', () => {
  it('欄位順序可以不同', () => {
    const categories = [{ id: 'liquid', title: '流動資金', items: [] }] as unknown as AssetCategory[];
    const r = parseAssets([['名稱', '餘額', '分類'], ['活存', '1,000', '流動資金']], categories);
    expect(validRowsOf(r)[0]).toMatchObject({ categoryId: 'liquid', item: { name: '活存', amount: 1000 } });
  });
});

describe('addFixedToMonth(匯入的每月固定項目)', () => {
  const item = { name: '房租', amount: 15000, category: 'General', isRecurring: true };
  const template = { income: [], expense: [{ ...item, id: 't1', name: '範本項目' }] };
  let n = 0;
  const genId = () => `g${++n}`;

  it('本月已有紀錄時加進本月,不動其他月份', () => {
    const records = { '2026-11': { income: [], expense: [] }, '2026-12': { income: [], expense: [{ ...item, id: 'a', name: '伙食' }] } };
    const next = addFixedToMonth(records, '2026-12', template, 'expense', [item], genId);
    expect(next['2026-12'].expense.map(i => i.name)).toEqual(['伙食', '房租']);
    expect(next['2026-11'].expense).toEqual([]);
  });
  it('本月還沒有紀錄時,以沿用的項目加上匯入的項目建立', () => {
    const next = addFixedToMonth({}, '2026-12', template, 'expense', [item], genId);
    expect(next['2026-12'].expense.map(i => i.name)).toEqual(['範本項目', '房租']);
  });
});
