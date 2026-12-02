// 讓 .claude/skills 下的每個 skill 都連結到 .agents/skills(npx skills 的主要存放處),
// 避免同一份 skill 存兩份。.claude/skills 不進 git;重新 clone 或新增 skill 後執行:npm run skills:link
// Windows 使用 junction(不需系統管理員權限),其他平台使用 symlink。
// 不會刪除任何實體資料夾:已存在的實體副本會略過並提示。
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const source = path.join(root, '.agents', 'skills');
const target = path.join(root, '.claude', 'skills');

if (!fs.existsSync(source)) {
  console.log('找不到 .agents/skills,略過');
  process.exit(0);
}
fs.mkdirSync(target, { recursive: true });

for (const name of fs.readdirSync(source)) {
  const from = path.join(source, name);
  if (!fs.statSync(from).isDirectory()) continue;
  const to = path.join(target, name);

  const existing = fs.lstatSync(to, { throwIfNoEntry: false });
  if (existing?.isSymbolicLink()) {
    if (path.resolve(target, fs.readlinkSync(to)) === path.resolve(from)) continue; // 已正確連結
    fs.unlinkSync(to); // 只移除指錯位置的連結本身,不動連結目標
  } else if (existing) {
    console.log(`略過 ${name}:.claude/skills/${name} 是實體資料夾(若內容與 .agents 相同,可手動刪除後重新執行)`);
    continue;
  }

  fs.symlinkSync(from, to, process.platform === 'win32' ? 'junction' : 'dir');
  console.log(`已連結 ${name}`);
}
