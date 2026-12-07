/** 年度回顧分享圖:直接用 Canvas 繪製(不依賴 html2canvas),1080×1350 適合社群貼文 */

export type ShareStat = { label: string; value: string; tone?: 'up' | 'down' | 'neutral' };

export type ShareImageInput = {
  year: number;
  headline: string;     // 例:淨資產成長
  headlineValue: string;
  headlineTone: 'up' | 'down' | 'neutral';
  subline?: string;
  stats: ShareStat[];   // 最多 6 格
  highlights: string[]; // 最多 3 句
};

const W = 1080;
const H = 1350;
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';

const TONE: Record<'up' | 'down' | 'neutral', string> = {
  up: '#fb7185', // 漲紅跌綠
  down: '#34d399',
  neutral: '#e0e7ff',
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 文字超出寬度時截斷加「…」 */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

export function drawShareImage(input: ShareImageInput): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 背景
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1e1b4b');
  bg.addColorStop(0.55, '#312e81');
  bg.addColorStop(1, '#4c1d95');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 裝飾光暈
  const glow = ctx.createRadialGradient(W * 0.85, 120, 10, W * 0.85, 120, 520);
  glow.addColorStop(0, 'rgba(167,139,250,0.35)');
  glow.addColorStop(1, 'rgba(167,139,250,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const pad = 80;
  ctx.textBaseline = 'alphabetic';

  // 標題
  ctx.fillStyle = 'rgba(224,231,255,0.75)';
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText('資產羅盤 Compass', pad, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 84px ${FONT}`;
  ctx.fillText(`${input.year} 年度回顧`, pad, 235);

  // 主數字
  ctx.fillStyle = 'rgba(224,231,255,0.8)';
  ctx.font = `500 36px ${FONT}`;
  ctx.fillText(input.headline, pad, 345);
  ctx.fillStyle = TONE[input.headlineTone];
  ctx.font = `800 112px ${FONT}`;
  ctx.fillText(fit(ctx, input.headlineValue, W - pad * 2), pad, 470);
  if (input.subline) {
    ctx.fillStyle = 'rgba(224,231,255,0.7)';
    ctx.font = `500 32px ${FONT}`;
    ctx.fillText(fit(ctx, input.subline, W - pad * 2), pad, 530);
  }

  // 數據格
  const stats = input.stats.slice(0, 6);
  const cols = 2;
  const gap = 24;
  const cardW = (W - pad * 2 - gap) / cols;
  const cardH = 150;
  const top = 590;
  stats.forEach((s, i) => {
    const x = pad + (i % cols) * (cardW + gap);
    const y = top + Math.floor(i / cols) * (cardH + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, cardW, cardH, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(224,231,255,0.7)';
    ctx.font = `500 28px ${FONT}`;
    ctx.fillText(fit(ctx, s.label, cardW - 56), x + 28, y + 56);
    ctx.fillStyle = TONE[s.tone ?? 'neutral'];
    ctx.font = `700 46px ${FONT}`;
    ctx.fillText(fit(ctx, s.value, cardW - 56), x + 28, y + 118);
  });

  // 亮點
  const rows = Math.ceil(stats.length / cols);
  let y = top + rows * (cardH + gap) + 50;
  ctx.font = `500 32px ${FONT}`;
  for (const h of input.highlights.slice(0, 3)) {
    if (y > H - 110) break;
    ctx.fillStyle = '#a5b4fc';
    ctx.fillText('✦', pad, y);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(fit(ctx, h, W - pad * 2 - 50), pad + 50, y);
    y += 58;
  }

  // 頁尾
  ctx.fillStyle = 'rgba(224,231,255,0.5)';
  ctx.font = `400 24px ${FONT}`;
  ctx.fillText('本圖由資產羅盤產生,僅供個人紀錄參考,不構成投資建議', pad, H - 60);

  return canvas;
}

export async function downloadShareImage(input: ShareImageInput, filename: string) {
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = drawShareImage(input);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('canvas_export_failed');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
