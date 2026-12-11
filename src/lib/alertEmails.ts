import { PLEDGE_CALL_RATIO, PLEDGE_WARN_RATIO, pledgeStatusOf, type PledgeRatio } from './pledgeCalc';
import { QUOTE_SOURCE_NOTICE } from './siteInfo';
import type { DividendOutlookItem } from './dividendOutlook';
import type { PriceAlertHit } from './priceAlertNotify';
import { escapeHtml as esc, emailDate, emailMoney, emailUnquotedNote } from './mailFormat';

/* ── 提醒類信件:質押維持率、除息、帳單/保費、到價 ── */

/** 提醒表格的表頭列 */
function alertTableHead(cols: [label: string, align: 'left' | 'right'][]): string {
  return `<tr style="background:#f9fafb;">${cols.map(([label, align]) =>
    `<th style="padding:8px 6px;text-align:${align};color:#6b7280;font-weight:600;">${label}</th>`).join('')}</tr>`;
}

/** 提醒類信件共用外框:淺色標頭 + 內文 + 頁尾說明(第一行為主要說明,其餘為小字附註) */
function alertEmailHtml(o: {
  theme: { bg: string; border: string; color: string };
  title: string;
  dateStr: string;
  body: string;
  footer: string[];
}): string {
  const [first, ...rest] = o.footer;
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:600px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
  <div style="background:${o.theme.bg};border-bottom:3px solid ${o.theme.border};padding:24px 28px;">
    <div style="font-size:20px;font-weight:700;color:${o.theme.color};">${o.title}</div>
    <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">${o.dateStr}</p>
  </div>
  <div style="padding:24px 28px;">${o.body}</div>
  <div style="padding:16px 28px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">${first}</p>
    ${rest.map(line => `<p style="font-size:10px;color:#9ca3af;margin:8px 0 0;text-align:center;line-height:1.5;">${line}</p>`).join('')}
  </div>
</div>
</body>
</html>`;
}

/** 警示信中一個平台的資料;callPrices 為 null 代表已低於追繳線或無法計算 */
export interface PledgeAlertRow extends PledgeRatio {
  callPrices?: {
    dropPct: number;
    holdings: { symbol: string; name?: string; price: number; callPrice: number }[];
  } | null;
}

/** 某平台再跌多少會被追繳,以及各檔擔保品的現價與追繳價(原幣別) */
function pledgeCallPriceHtml(p: PledgeAlertRow): string {
  if (!p.callPrices) return '';
  const price = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const cell = 'padding:6px;border-bottom:1px solid #e5e7eb;';
  return `
    <div style="margin-top:16px;">
      <p style="font-size:13px;color:#374151;margin:0 0 8px;"><strong>${esc(p.platform)}</strong> ${p.callPrices.holdings.length === 1 ? '股價' : '擔保品一起'}再跌 <strong>${p.callPrices.dropPct.toFixed(1)}%</strong> 會碰到追繳線 ${PLEDGE_CALL_RATIO}%：</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${alertTableHead([['擔保品', 'left'], ['現價', 'right'], ['追繳價', 'right']])}
        ${p.callPrices.holdings.map(h => `<tr><td style="${cell}">${esc(h.name ?? h.symbol.replace(/\.TWO?$/, ''))}</td><td style="${cell}text-align:right;">${price(h.price)}</td><td style="${cell}text-align:right;font-weight:700;">${price(h.callPrice)}</td></tr>`).join('')}
      </table>
    </div>`;
}

export function buildPledgeAlertHtml(data: {
  isDanger: boolean;
  platformName: string;
  ratio: number;
  pledgeData: PledgeAlertRow[];
}): string {
  const { isDanger, platformName, ratio, pledgeData } = data;
  const headerColor = isDanger ? '#dc2626' : '#d97706';
  const dateStr = emailDate();
  const ratioColor = (r: number) => { const st = pledgeStatusOf(r); return st === 'danger' ? '#dc2626' : st === 'warn' ? '#d97706' : '#059669'; };

  // 用表格排版:多數信箱(Outlook、部分 Gmail)不支援 flex
  const rows = `<table style="width:100%;border-collapse:collapse;">${pledgeData.map(p => `
    <tr>
      <td style="padding:8px 4px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#374151;">${esc(p.platform)}${emailUnquotedNote(p.unquoted, p.collateralValue > 0)}</td>
      <td style="padding:8px 4px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:14px;font-weight:700;color:${p.ratio > 0 ? ratioColor(p.ratio) : '#9ca3af'};">${p.ratio > 0 ? p.ratio.toFixed(1) + '%' : '—'}</td>
    </tr>`).join('')}</table>`;

  return alertEmailHtml({
    theme: isDanger
      ? { bg: '#fef2f2', border: '#fecaca', color: headerColor }
      : { bg: '#fffbeb', border: '#fde68a', color: headerColor },
    title: isDanger ? '⚠️ 緊急：質押維持率已低於追繳線' : '⚡ 注意：質押維持率進入警戒區',
    dateStr,
    body: `
    <p style="font-size:15px;color:#374151;margin:0 0 12px;">您的質押帳戶 <strong>${esc(platformName)}</strong> 維持率已${isDanger ? `低於追繳線 ${PLEDGE_CALL_RATIO}%` : `低於警戒線 ${PLEDGE_WARN_RATIO}%`}，目前為 <strong style="color:${headerColor};">${ratio.toFixed(1)}%</strong>。</p>
    <p style="font-size:14px;color:#374151;margin:0 0 20px;">${isDanger ? '⚠️ 請立即補繳擔保品或部分還款，以避免被處分擔保品。' : `建議適時補繳擔保品或部分還款，避免跌破追繳線 ${PLEDGE_CALL_RATIO}%。`}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:16px;">
      <div style="font-size:13px;font-weight:700;color:#374151;margin-bottom:12px;">各平台質押狀況</div>
      ${rows}
    </div>
    ${pledgeData.map(pledgeCallPriceHtml).join('')}`,
    footer: [
      `此信件由資產羅盤自動產生 · ${dateStr}`,
      `本提醒僅供參考，可能因報價延遲或系統問題而延遲或未送達，請以券商正式通知為準。${esc(QUOTE_SOURCE_NOTICE)}`,
    ],
  });
}

/** 除息前提醒信 */
export function dividendReminderSubject(items: DividendOutlookItem[]): string {
  const first = items[0];
  const name = first.name ?? first.symbol;
  return items.length === 1
    ? `[除息提醒] ${name} ${first.exDate} 除息`
    : `[除息提醒] ${name} 等 ${items.length} 檔即將除息`;
}

export function buildDividendReminderHtml(items: DividendOutlookItem[]): string {
  const total = items.reduce((s, d) => s + (d.amountTWD ?? 0), 0);
  const rows = items.map(d => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;white-space:nowrap;">${esc(d.exDate)}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${esc(d.name ?? d.symbol)} <span style="color:#9ca3af;">${esc(d.symbol)}</span>${d.announced ? '' : ' <span style="color:#9ca3af;">(預估)</span>'}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;">${d.dividendPerShare ?? '未公告'}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;color:#059669;">${d.amountTWD !== null ? emailMoney(d.amountTWD) : '—'}</td>
    </tr>`).join('');
  return alertEmailHtml({
    theme: { bg: '#ecfdf5', border: '#a7f3d0', color: '#047857' },
    title: '💰 即將除息提醒',
    dateStr: emailDate(),
    body: `
    <p style="font-size:14px;color:#374151;margin:0 0 16px;">以下持股將在近日除息，預計可領約 <strong style="color:#047857;">${emailMoney(total)}</strong>（以目前持股估算）。除息日前一個交易日收盤仍持有才有權領息。</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${alertTableHead([['除息日', 'left'], ['標的', 'left'], ['每股', 'right'], ['預計金額', 'right']])}
      ${rows}
    </table>`,
    footer: [
      '此信件由資產羅盤自動產生 · 可在「設定」關閉除息提醒',
      '除息資料取自證交所／櫃買中心／Yahoo Finance，「預估」為依去年同期推算，實際以公司公告為準。',
    ],
  });
}

/** 信用卡繳款與保費繳費提醒信 */
export interface BillReminderItem {
  kind: 'card' | 'premium';
  name: string;
  dueDate: string;
  daysLeft: number;
  amount: number;
  /** 信用卡自動扣繳;保費為保險公司名稱 */
  note?: string;
}

export function billReminderSubject(items: BillReminderItem[]): string {
  const overdue = items.some(i => i.daysLeft < 0);
  const first = items[0];
  const what = first.kind === 'card' ? '信用卡' : '保費';
  if (items.length === 1) return `[${overdue ? '逾期' : '繳費提醒'}] ${first.name} ${what} ${first.dueDate} 到期`;
  return `[${overdue ? '逾期' : '繳費提醒'}] ${first.name} 等 ${items.length} 筆帳單即將到期`;
}

export function buildBillReminderHtml(items: BillReminderItem[]): string {
  const total = items.reduce((s, i) => s + i.amount, 0);
  const when = (d: number) => (d < 0 ? `<span style="color:#dc2626;font-weight:700;">逾期 ${-d} 天</span>` : d === 0 ? '<span style="color:#d97706;font-weight:700;">今天</span>' : `${d} 天後`);
  const rows = items.map(i => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;white-space:nowrap;">${esc(i.dueDate)}<br><span style="font-size:11px;">${when(i.daysLeft)}</span></td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${i.kind === 'card' ? '信用卡' : '保費'}｜${esc(i.name)}${i.note ? ` <span style="color:#9ca3af;">${esc(i.note)}</span>` : ''}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;white-space:nowrap;">${emailMoney(i.amount)}</td>
    </tr>`).join('');
  return alertEmailHtml({
    theme: { bg: '#f0f9ff', border: '#bae6fd', color: '#0369a1' },
    title: '🧾 繳費提醒',
    dateStr: emailDate(),
    body: `
    <p style="font-size:14px;color:#374151;margin:0 0 16px;">以下帳單即將到期，合計 <strong style="color:#0369a1;">${emailMoney(total)}</strong>。繳完後請到資產羅盤按「已繳」，就不會再收到這筆提醒。</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${alertTableHead([['到期日', 'left'], ['項目', 'left'], ['金額', 'right']])}
      ${rows}
    </table>`,
    footer: ['此信件由資產羅盤自動產生 · 可在「設定」關閉繳費提醒'],
  });
}

/** 到價提醒信 */
export function priceAlertSubject(hits: PriceAlertHit[]): string {
  const first = hits[0];
  const name = first.name ?? first.symbol;
  const what = first.hit === 'above' ? '達到目標價' : '跌破停損價';
  return hits.length === 1 ? `[到價提醒] ${name} ${what} ${first.target}` : `[到價提醒] ${name} 等 ${hits.length} 檔觸發`;
}

export function buildPriceAlertHtml(hits: PriceAlertHit[]): string {
  const price = (n: number, c: string) => `${c === 'USD' ? '$' : 'NT$'}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const rows = hits.map(h => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${esc(h.name ?? h.symbol)} <span style="color:#9ca3af;">${esc(h.symbol)}</span></td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;font-weight:700;color:${h.hit === 'above' ? '#dc2626' : '#059669'};">${h.hit === 'above' ? '達到目標價' : '跌破停損價'}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;">${price(h.target, h.currency)}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;">${price(h.price, h.currency)}</td>
    </tr>`).join('');
  return alertEmailHtml({
    theme: { bg: '#fffbeb', border: '#fde68a', color: '#b45309' },
    title: '🔔 到價提醒',
    dateStr: emailDate(),
    body: `
    <p style="font-size:14px;color:#374151;margin:0 0 16px;">以下持股觸及您設定的目標價或停損價：</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${alertTableHead([['標的', 'left'], ['狀態', 'left'], ['設定價', 'right'], ['目前價', 'right']])}
      ${rows}
    </table>
    <p style="font-size:12px;color:#6b7280;margin:16px 0 0;">同一個價位只會通知一次；價格回到區間外後再次觸發會重新通知。</p>`,
    footer: [
      '此信件由資產羅盤自動產生 · 可在「設定」關閉到價提醒',
      `每日排程檢查一次，價格可能延遲，請以券商報價為準。${esc(QUOTE_SOURCE_NOTICE)}`,
    ],
  });
}
