import { describe, it, expect } from 'vitest';
import {
  parseStocks, parseAssets, parseCashflow, CSV_TEMPLATES,
  validRowsOf, mergeImportedStocks, appendImportedAssets,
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
      symbol: '2330.TW', shares: 2000, avgCost: 600, platform: '元大',
      collateralShares: 500, sector: '科技', purchaseDate: '2023-01-15',
    });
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
