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
const SURFACE = 'oklch(21.5% 0.018 264)';
const PAGE = 'oklch(14.5% 0.014 264)';

function parse(oklch) {
  const [l, c, h] = oklch.replace(/oklch\(|\)/g, '').trim().split(/\s+/);
  return { c: parseFloat(c), h: parseFloat(h) };
}

function neutral(hue) {
  const { c, h } = parse(palette[hue]['500']);
  const cc = Math.min(c, 0.03).toFixed(3);
  // 50~300 常用於細分底色與邊框:與卡片底色(21.5%)拉開距離,邊框才看得見
  const L = { 50: 25, 100: 30, 200: 37, 300: 45, 400: 56, 500: 69, 600: 79, 700: 86, 800: 91, 900: 95, 950: 98 };
  return Object.entries(L).map(([s, l]) => `  --color-${hue}-${s}: oklch(${l}% ${cc} ${h});`);
}

function chromatic(hue) {
  const p = palette[hue];
  const mix = (pct) => `color-mix(in oklab, ${p['500']} ${pct}%, ${SURFACE})`;
  const map = {
    50: mix(14),
    100: mix(22),
    200: mix(34),
    300: mix(50),
    400: p['400'],
    500: p['500'],
    600: `color-mix(in oklab, ${p['400']} 50%, ${p['500']})`,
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
  --color-text-main: oklch(93% 0.01 264);
  --color-text-muted: oklch(68% 0.02 264);
${lines.join('\n')}
}
`;

// text-white/N 幾乎都用在彩色底上的半透明白字:深色模式仍要是白色(--color-white 已改成卡片底色)
const alphas = Array.from({ length: 19 }, (_, i) => (i + 1) * 5);
const whiteText = alphas
  .map(a => `html.dark .text-white\\/${a} { color: rgb(255 255 255 / ${a}%); }`)
  .join('\n');

const out2 = `${out}
${whiteText}

/* 固定深色底的區塊(例如漸層主視覺):範圍內 white 恢復成真正的白色 */
html.dark .keep-white { --color-white: #fff; }
`;

const target = path.join(root, 'src/styles/dark-palette.css');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out2);
console.log(`wrote ${path.relative(root, target)} (${lines.length} vars)`);
