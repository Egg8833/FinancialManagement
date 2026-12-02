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
const PAGE = 'oklch(16.5% 0.016 264)';

function parse(oklch) {
  const [l, c, h] = oklch.replace(/oklch\(|\)/g, '').trim().split(/\s+/);
  return { c: parseFloat(c), h: parseFloat(h) };
}

function neutral(hue) {
  const { c, h } = parse(palette[hue]['500']);
  const cc = Math.min(c, 0.03).toFixed(3);
  const L = { 50: 24.5, 100: 27.5, 200: 32, 300: 40, 400: 55, 500: 68, 600: 78, 700: 85, 800: 90.5, 900: 95, 950: 98 };
  return Object.entries(L).map(([s, l]) => `  --color-${hue}-${s}: oklch(${l}% ${cc} ${h});`);
}

function chromatic(hue) {
  const p = palette[hue];
  const mix = (pct) => `color-mix(in oklab, ${p['500']} ${pct}%, ${SURFACE})`;
  const map = {
    50: mix(12),
    100: mix(18),
    200: mix(28),
    300: mix(45),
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

const target = path.join(root, 'src/styles/dark-palette.css');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out);
console.log(`wrote ${path.relative(root, target)} (${lines.length} vars)`);
