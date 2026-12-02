// 產生深色模式色盤:讀取 Tailwind 預設色票,在 html.dark 底下把各色階重新對應。
// 全站元件不需逐一加 dark: class——淺色底(50~300)變成深色底、深色字(600~950)變成淺色字。
// 用法:node scripts/gen-dark-palette.mjs  (Tailwind 升級後重跑一次即可)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const themeCss = fs.readFileSync(path.join(root, 'node_modules/tailwindcss/theme.css'), 'utf8');

const palette = {};
for (const m of themeCss.matchAll(/--color-([a-z]+)-(\d+):\s*(oklch\([^)]+\));/g)) {
  const [, hue, shade, value] = m;
  (palette[hue] ??= {})[shade] = value;
}

const NEUTRALS = new Set(['slate', 'gray', 'zinc', 'neutral', 'stone', 'mauve', 'olive', 'mist', 'taupe']);

/** 卡片底色(取代 white)與頁面底色 */
// 中性色採低彩度石墨灰(不偏藍),讓彩色重點更突出;頁面與卡片拉開明度差,以底色而非框線分層
const SURFACE = 'oklch(21.5% 0.008 260)';
const PAGE = 'oklch(12% 0.006 260)';

function parse(oklch) {
  const [l, c, h] = oklch.replace(/oklch\(|\)/g, '').trim().split(/\s+/);
  return { c: parseFloat(c), h: parseFloat(h) };
}

function neutral(hue) {
  const { h } = parse(palette[hue]['500']);
  // 50~300:卡片內的細分底色、分隔線、框線;400 以上:文字(由淡到濃)
  const L = { 50: 25.5, 100: 29, 200: 34, 300: 42, 400: 60, 500: 71, 600: 80, 700: 87, 800: 92, 900: 96, 950: 98.5 };
  const C = { 50: 0.008, 100: 0.009, 200: 0.01, 300: 0.012, 400: 0.014, 500: 0.012, 600: 0.01, 700: 0.008, 800: 0.006, 900: 0.004, 950: 0.002 };
  return Object.entries(L).map(([s, l]) => `  --color-${hue}-${s}: oklch(${l}% ${C[s]} ${h});`);
}

function chromatic(hue) {
  const p = palette[hue];
  const mix = (pct) => `color-mix(in oklab, ${p['500']} ${pct}%, ${SURFACE})`;
  const map = {
    50: mix(13),
    100: mix(20),
    200: mix(32),
    300: mix(48),
    400: p['400'],
    500: p['500'],
    // 600 常用於主要按鈕(白字)與強調文字:保持飽和,只略為提亮
    600: `color-mix(in oklab, ${p['400']} 25%, ${p['500']})`,
    700: p['300'],
    800: p['200'],
    900: p['100'],
    950: p['50'],
  };
  return Object.entries(map).map(([s, v]) => `  --color-${hue}-${s}: ${v};`);
}

const lines = [];
for (const hue of Object.keys(palette)) {
  if (!palette[hue]['500']) continue;
  lines.push(...(NEUTRALS.has(hue) ? neutral(hue) : chromatic(hue)));
}

const out = `/* 由 scripts/gen-dark-palette.mjs 產生,請勿手動修改 */
html.dark {
  color-scheme: dark;
  --color-white: ${SURFACE};
  --color-bg-light: ${PAGE};
  --color-card: ${SURFACE};
  --color-text-main: oklch(95% 0.004 260);
  --color-text-muted: oklch(71% 0.012 260);
${lines.join('\n')}
}
`;

// text-white/N 幾乎都用在彩色底上的半透明白字:深色模式仍要是白色(--color-white 已改成卡片底色)
const alphas = Array.from({ length: 19 }, (_, i) => (i + 1) * 5);
const whiteText = alphas
  .map(a => `html.dark .text-white\\/${a} { color: rgb(255 255 255 / ${a}%); }`)
  .join('\n');

// 實心按鈕(bg-*-600 + 白字):背景維持原本的飽和深色,白字才清楚;文字用的 *-600 仍走上方提亮後的變數
const solidButtons = Object.keys(palette)
  .filter(h => !NEUTRALS.has(h) && palette[h]['600'])
  .map(h => `html.dark .bg-${h}-600 { background-color: ${palette[h]['600']}; }\n`
    + `html.dark .hover\\:bg-${h}-700:hover { background-color: ${palette[h]['500']}; }`)
  .join('\n');

// 漸層卡片(from/via/to-*-600~800,通常配白字):維持原本的飽和深色,避免被映射成淺色
const gradientStops = Object.keys(palette)
  .filter(h => !NEUTRALS.has(h) && palette[h]['600'])
  .flatMap(h => ['600', '700', '800'].flatMap(shade => [
    `html.dark .from-${h}-${shade} { --tw-gradient-from: ${palette[h][shade]}; }`,
    `html.dark .via-${h}-${shade} { --tw-gradient-via: ${palette[h][shade]}; }`,
    `html.dark .to-${h}-${shade} { --tw-gradient-to: ${palette[h][shade]}; }`,
  ]))
  .join('\n');

const out2 = `${out}
${solidButtons}

${gradientStops}

${whiteText}

/* 固定深色底的區塊(例如漸層主視覺):範圍內 white 恢復成真正的白色 */
html.dark .keep-white { --color-white: #fff; }
`;

const target = path.join(root, 'src/styles/dark-palette.css');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out2);
console.log(`wrote ${path.relative(root, target)} (${lines.length} vars)`);
