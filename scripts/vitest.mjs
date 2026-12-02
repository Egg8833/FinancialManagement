// Windows 上 VS Code / Git Bash 的工作目錄可能是小寫磁碟代號(c:\…),
// Vitest 會因路徑大小寫不同把 `vitest` 模組載入兩次(一份 c:/、一份 C:/),
// 導致 describe() 找不到 runner("Cannot read properties of undefined (reading 'config')")。
// 先把 cwd 與 Vitest 進入點都統一成大寫磁碟代號,再啟動 Vitest CLI(參數原樣傳遞)。
import { createRequire } from 'module';
import { pathToFileURL } from 'url';

const upperDrive = p => p.replace(/^[a-z]:/, d => d.toUpperCase());

process.chdir(upperDrive(process.cwd()));

const require = createRequire(import.meta.url);
const entry = upperDrive(require.resolve('vitest/package.json')).replace(/package\.json$/, 'vitest.mjs');
await import(pathToFileURL(entry).href);
