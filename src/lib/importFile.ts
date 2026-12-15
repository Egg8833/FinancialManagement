/** 把 CSV / xlsx 檔案內容讀成二維陣列(第一列為表頭)。xlsx 套件很大(~400KB),呼叫時才載入 */
export async function readSheetRows(data: Uint8Array): Promise<unknown[][]> {
  const XLSX = await import('xlsx');
  // CSV 以 raw 讀取:否則 0050 會被當成數字 50、日期變成序號
  const workbook = isZip(data)
    ? XLSX.read(data, { type: 'array' })
    : XLSX.read(decodeText(data), { type: 'string', raw: true });
  return XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '' });
}

/** xlsx 是 zip 檔,開頭固定為 PK */
const isZip = (data: Uint8Array) => data[0] === 0x50 && data[1] === 0x4b;

/** 先試 UTF-8(TextDecoder 會自動去掉 BOM),不是的話視為 Big5(台灣券商匯出檔常見) */
function decodeText(data: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('big5').decode(data);
  }
}
