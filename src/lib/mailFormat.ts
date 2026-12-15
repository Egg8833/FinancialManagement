/** 信件共用的格式化與跳脫工具(報表信、提醒信共用) */
import { APP_TIME_ZONE } from './dateUtils';

/** 台股股數:整張顯示「N 張」,零股顯示「N 股」,兩者都有時「N 張 M 股」(不可四捨五入成整張) */
export function formatTwShares(shares: number): string {
  const lots = Math.floor(shares / 1000);
  const odd = Math.round(shares - lots * 1000);
  if (lots === 0) return `${odd.toLocaleString('en-US')} 股`;
  if (odd === 0) return `${lots.toLocaleString('en-US')} 張`;
  return `${lots.toLocaleString('en-US')} 張 ${odd} 股`;
}
const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#039;': "'",
};

/** 由信件 HTML 產生純文字版本:保留段落與表格列的換行,去除標籤與樣式 */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li|table|section)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, '  ')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z#0-9]+;/gi, e => ENTITIES[e.toLowerCase()] ?? e)
    .split('\n')
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 跳脫 HTML 特殊字元;信件中所有使用者輸入的文字都必須經過此函式。 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 信件日期:2026年12月7日 星期一(台灣時區;伺服器在 UTC) */
export function emailDate(at: Date = new Date()): string {
  return at.toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', timeZone: APP_TIME_ZONE });
}

/** 擔保品查不到報價時的附註;hasValue = 同平台其他擔保品有報價,維持率仍可估計 */
export function emailUnquotedNote(symbols: string[] | undefined, hasValue: boolean): string {
  if (!symbols?.length) return '';
  const names = symbols.map(s => escapeHtml(s.replace(/\.TWO?$/, ''))).join('、');
  return `<div style="font-size:11px;color:#9ca3af;">${names} 暫時查不到報價，${hasValue ? '先以買進成本估計' : '無法計算維持率'}</div>`;
}

/** 信件金額(四捨五入到元) */
export const emailMoney = (n: number) => `NT$ ${Math.round(n).toLocaleString('en-US')}`;

export const C_RED = '#dc2626';
export const C_YELLOW = '#d97706';
export const C_GREEN = '#059669';
/** 台灣慣例:漲 = 紅, 跌 = 綠 */
export const twPnlColor = (v: number) => (v >= 0 ? C_RED : C_GREEN);
export const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
