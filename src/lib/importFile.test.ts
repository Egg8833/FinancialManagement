import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { readSheetRows } from './importFile';

const utf8 = (s: string) => new TextEncoder().encode(s);

describe('readSheetRows', () => {
  it('CSV 保留 ETF 代號開頭的 0 與日期原文', async () => {
    const rows = await readSheetRows(utf8('\uFEFF代號,股數,購買日期\n0050,"1,000",2023-01-15\n'));
    expect(rows).toEqual([['代號', '股數', '購買日期'], ['0050', '1,000', '2023-01-15']]);
  });

  it('沒有 BOM 的 UTF-8 中文不會變亂碼', async () => {
    expect((await readSheetRows(utf8('代號,名稱\n2330,台積電\n')))[1]).toEqual(['2330', '台積電']);
  });

  it('Big5 編碼(台灣券商常見)的 CSV 可正確讀取', async () => {
    // 「代號\n2330」的 Big5 位元組
    const big5 = new Uint8Array([0xa5, 0x4e, 0xb8, 0xb9, 0x0a, 0x32, 0x33, 0x33, 0x30]);
    expect(await readSheetRows(big5)).toEqual([['代號'], ['2330']]);
  });

  it('讀取 xlsx 第一張工作表', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['代號', '股數'], ['0050', 1000]]), 's');
    const data = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
    expect(await readSheetRows(data)).toEqual([['代號', '股數'], ['0050', 1000]]);
  });
});
