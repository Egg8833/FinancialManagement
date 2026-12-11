// 更新上櫃股票與 ETF 的中文名稱(src/lib/otcNames.json)。
// 櫃買中心會擋海外主機,請在台灣的網路執行:npm run names:otc
import { writeFileSync } from 'node:fs';

const URL_QUOTES = 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_quotes';
const WANTED = /^(\d{4}|0\d{4,5}[A-Z]?)$/;

const res = await fetch(URL_QUOTES, { signal: AbortSignal.timeout(30_000) });
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const rows = await res.json();
const entries = rows
  .map(r => [r.SecuritiesCompanyCode?.trim(), r.CompanyName?.trim()])
  .filter(([code, name]) => code && name && WANTED.test(code))
  .sort(([a], [b]) => (a < b ? -1 : 1));
if (entries.length < 500) throw new Error(`資料筆數異常(${entries.length}),不更新`);

// 名單很長,一行一檔方便看差異;純數字代號用物件鍵會被重排,因此自行組字串
const body = entries.map(([code, name]) => `  ${JSON.stringify(code)}: ${JSON.stringify(name)}`).join(',\n');
writeFileSync(new URL('../src/lib/otcNames.json', import.meta.url), `{\n${body}\n}\n`);
console.log(`已更新 ${entries.length} 檔上櫃名稱`);
