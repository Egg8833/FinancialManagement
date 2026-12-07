import nodemailer from 'nodemailer';
import { PLEDGE_CALL_RATIO, PLEDGE_WARN_RATIO, pledgeStatusOf } from './pledgeCalc';
import { INVESTMENT_DISCLAIMER, QUOTE_SOURCE_NOTICE } from './siteInfo';
import { dateStrInTimeZone } from './dateUtils';
import type { DividendOutlook, DividendOutlookItem } from './dividendOutlook';
import type { PriceAlertHit } from './priceAlertNotify';

let _transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      host: process.env.EMAIL_SERVER_HOST,
      port: Number(process.env.EMAIL_SERVER_PORT) || 465,
      secure: Number(process.env.EMAIL_SERVER_PORT) === 465,
      auth: {
        user: process.env.EMAIL_SERVER_USER,
        pass: process.env.EMAIL_SERVER_PASSWORD,
      },
    });
  }
  return _transporter;
}

/**
 * 寄信。可接任何 SMTP 服務(Gmail、Resend、Postmark…),只要改環境變數:
 *   EMAIL_SERVER_HOST / PORT / USER / PASSWORD — SMTP 連線
 *   EMAIL_FROM       — 寄件地址;用交易型郵件服務時須是已驗證網域下的地址
 *   EMAIL_FROM_NAME  — 寄件人顯示名稱(選填,預設「資產羅盤」)
 *   EMAIL_REPLY_TO   — 收件人按「回覆」時的地址(選填)
 * 同時附上純文字版本:只有 HTML 的信是常見的垃圾郵件特徵。
 */
export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }) {
  const fromName = (process.env.EMAIL_FROM_NAME || '資產羅盤').replace(/"/g, '');
  const info = await getTransporter().sendMail({
    from: `"${fromName}" <${process.env.EMAIL_FROM || process.env.EMAIL_SERVER_USER}>`,
    to,
    subject,
    html,
    text: htmlToText(html),
    ...(process.env.EMAIL_REPLY_TO ? { replyTo: process.env.EMAIL_REPLY_TO } : {}),
  });

  return info;
}

/** 台股股數:整張顯示「N 張」,零股顯示「N 股」,兩者都有時「N 張 M 股」(不可四捨五入成整張) */
export function formatTwShares(shares: number): string {
  const lots = Math.floor(shares / 1000);
  const odd = Math.round(shares - lots * 1000);
  if (lots === 0) return `${odd.toLocaleString('en-US')} 股`;
  if (odd === 0) return `${lots.toLocaleString('en-US')} 張`;
  return `${lots.toLocaleString('en-US')} 張 ${odd} 股`;
}

/** 資產報表信的主旨。不放 emoji(提高垃圾郵件分數);日期用台灣時區(伺服器在 UTC) */
export function reportSubject(now: Date = new Date()): string {
  const [y, m, d] = dateStrInTimeZone(now).split('-').map(Number);
  return `資產羅盤 資產報表 ${y}/${m}/${d}`;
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
const esc = escapeHtml;

// ── Types ──
export type ReportAssetCategory = {
  title: string;
  items: { name: string; amount: number }[];
};

export type ReportLiability = {
  name: string;
  description?: string;
  amount: number;
};

export type ReportLoan = {
  name: string;
  bank: string;
  principal: number;
  interestRate: number;
  monthlyPayment: number;
  remainingPeriods: number;
};

export type ReportStakingItem = {
  name: string;
  protocol: string;
  value: number;
  apy: number;
  stakingType: 'borrow' | 'earn';
  monthlyInterest: number;
  borrowDate?: string;
  repayDate?: string;
};

export type ReportStockItem = {
  symbol: string;
  shortName?: string;
  platform?: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  currency: string;
  changePercent: number;
  marketValueTWD: number;
  costBasis: number;
  unrealizedPnL: number;
  unrealizedPnLPct: number;
  /** 到價提醒觸發狀態（above=達目標價、below=跌破停損） */
  priceAlert?: { hit: 'above' | 'below'; target: number };
};

export type ReportPledgeRatio = {
  platform: string;
  ratio: number;
  totalBorrowValue: number;
  totalCollateralValueTWD: number;
  buffer: number;
  shortage: number;
  isRed: boolean;
  isYellow: boolean;
};

export type ReportPayload = {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  totalMonthlyIncome: number;
  totalMonthlyExpense: number;
  monthlyNetCashFlow: number;
  combinedAssets: ReportAssetCategory[];
  combinedLiabilities: ReportLiability[];
  loans: ReportLoan[];
  stakingItems: ReportStakingItem[];
  stockItems: ReportStockItem[];
  pledgeRatioData?: ReportPledgeRatio[];
  /** 股利概況(排程有查到除息資料時才有) */
  dividends?: DividendOutlook;
  usdToTwd: number;
  generatedAt: string;
};

// ── HTML Generator ──
export function generateAssetReportHtml(data: ReportPayload): string {
  const fmt = (n: number) => `NT$ ${n.toLocaleString('en-US')}`;
  const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
  const dateStr = new Date(data.generatedAt || Date.now()).toLocaleDateString('zh-TW', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  });

  // Palette
  const C_RED = '#dc2626';
  const C_YELLOW = '#d97706';
  const C_GREEN = '#059669';
  // 台灣慣例：漲 = 紅, 跌 = 綠
  const twPnlColor = (v: number) => v >= 0 ? C_RED : C_GREEN;
  const pledgeColor = (isRed: boolean, isYellow: boolean) => isRed ? C_RED : isYellow ? C_YELLOW : C_GREEN;

  const cashFlowColor = data.monthlyNetCashFlow >= 0 ? '#10b981' : '#ef4444';
  const totalStockValue = data.stockItems.reduce((s, i) => s + i.marketValueTWD, 0);
  const totalUnrealizedPnL = data.stockItems.reduce((s, i) => s + i.unrealizedPnL, 0);

  const raw = `
<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:660px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

  <!-- Header -->
  <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:32px 28px;color:#fff;">
    <div style="font-size:11px;opacity:0.7;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">Compass Asset Report</div>
    <h1 style="margin:0 0 4px 0;font-size:22px;">📊 每週資產狀況報表</h1>
    <p style="margin:0;font-size:13px;opacity:0.85;">${dateStr}</p>
  </div>

  <!-- KPI Summary -->
  <div style="padding:24px 28px 0;">
    <table style="width:100%;border-collapse:collapse;">
      <tr>
        <td style="padding:14px 16px;background:#f0fdf4;border-radius:10px;width:33%;vertical-align:top;">
          <div style="font-size:11px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">總資產</div>
          <div style="font-size:20px;font-weight:700;color:#059669;margin-top:4px;">${fmt(data.totalAssets)}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:14px 16px;background:#fef2f2;border-radius:10px;width:33%;vertical-align:top;">
          <div style="font-size:11px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">總負債</div>
          <div style="font-size:20px;font-weight:700;color:#dc2626;margin-top:4px;">${fmt(data.totalLiabilities)}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:14px 16px;background:#eef2ff;border-radius:10px;width:33%;vertical-align:top;">
          <div style="font-size:11px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">淨資產</div>
          <div style="font-size:20px;font-weight:700;color:#4f46e5;margin-top:4px;">${fmt(data.netWorth)}</div>
        </td>
      </tr>
    </table>
  </div>

  <!-- Cash Flow -->
  <div style="padding:20px 28px 0;">
    <div style="background:#fafafa;border-radius:10px;padding:16px 20px;">
      <div style="font-size:13px;font-weight:700;color:#374151;margin-bottom:10px;">💰 每月現金流</div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr>
          <td style="padding:4px 0;color:#6b7280;">每月收入</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;color:#059669;">${fmt(data.totalMonthlyIncome)}</td>
        </tr>
        <tr>
          <td style="padding:4px 0;color:#6b7280;">每月支出</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;color:#dc2626;">${fmt(data.totalMonthlyExpense)}</td>
        </tr>
        <tr style="border-top:1px solid #e5e7eb;">
          <td style="padding:8px 0 0;font-weight:700;color:#374151;">月淨現金流</td>
          <td style="padding:8px 0 0;text-align:right;font-weight:700;color:${cashFlowColor};">${fmt(data.monthlyNetCashFlow)}</td>
        </tr>
      </table>
    </div>
  </div>

  <!-- Assets Detail -->
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">📦 資產明細</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${data.combinedAssets.map(cat => `
        <tr><td colspan="2" style="padding:8px 12px;background:#f3f4f6;font-weight:700;color:#374151;border-radius:6px;">${esc(cat.title)}</td></tr>
        ${cat.items.map(item => `
          <tr>
            <td style="padding:6px 12px;color:#4b5563;border-bottom:1px solid #f3f4f6;">${esc(item.name)}</td>
            <td style="padding:6px 12px;text-align:right;font-weight:600;color:#374151;border-bottom:1px solid #f3f4f6;">${fmt(item.amount)}</td>
          </tr>
        `).join('')}
      `).join('')}
    </table>
  </div>

  <!-- Liabilities Detail -->
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">📋 負債明細</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${data.combinedLiabilities.map(item => `
        <tr>
          <td style="padding:6px 12px;color:#4b5563;border-bottom:1px solid #f3f4f6;">
            ${esc(item.name)}
            ${item.description ? `<div style="font-size:11px;color:#9ca3af;">${esc(item.description)}</div>` : ''}
          </td>
          <td style="padding:6px 12px;text-align:right;font-weight:600;color:#dc2626;border-bottom:1px solid #f3f4f6;">${fmt(item.amount)}</td>
        </tr>
      `).join('')}
    </table>
  </div>

  <!-- Loans -->
  ${data.loans.length > 0 ? `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">🏦 貸款進度</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px;text-align:left;color:#6b7280;font-weight:600;">貸款</th>
        <th style="padding:8px;text-align:right;color:#6b7280;font-weight:600;">剩餘本金</th>
        <th style="padding:8px;text-align:right;color:#6b7280;font-weight:600;">月繳</th>
        <th style="padding:8px;text-align:right;color:#6b7280;font-weight:600;">剩餘期數</th>
      </tr>
      ${data.loans.map(loan => `
        <tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;">${esc(loan.name)}（${esc(loan.bank)}）</td>
          <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #f3f4f6;">${fmt(loan.principal)}</td>
          <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #f3f4f6;">${fmt(loan.monthlyPayment)}</td>
          <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #f3f4f6;">${loan.remainingPeriods} 期</td>
        </tr>
      `).join('')}
    </table>
  </div>
  ` : ''}

  <!-- ── 投資標的清單 ── -->
  ${data.stockItems.length > 0 ? `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">📈 持股資產狀況</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px;">
      <tr>
        <td style="padding:10px 14px;background:#f0fdf4;border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">持股總市值</div>
          <div style="font-size:16px;font-weight:700;color:#059669;">${fmt(totalStockValue)}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:10px 14px;background:${totalUnrealizedPnL >= 0 ? '#fef2f2' : '#f0fdf4'};border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">未實現損益</div>
          <div style="font-size:16px;font-weight:700;color:${twPnlColor(totalUnrealizedPnL)};">${totalUnrealizedPnL >= 0 ? '+' : ''}${fmt(totalUnrealizedPnL)}</div>
        </td>
      </tr>
    </table>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 10px;text-align:left;color:#6b7280;font-weight:600;">投資標的</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">現價</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">漲跌幅</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">市值(TWD)</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">損益</th>
      </tr>
      ${data.stockItems.map(stock => {
        const isTW = stock.symbol.endsWith('.TW') || stock.symbol.endsWith('.TWO');
        const displaySymbol = isTW ? stock.symbol.replace(/\.(TW|TWO)$/, '') : stock.symbol;
        const priceDisplay = stock.currency === 'USD'
          ? `$${stock.currentPrice.toFixed(2)}`
          : `${stock.currentPrice.toLocaleString('en-US')}`;
        const changeColor = twPnlColor(stock.changePercent);
        const pnlColor = twPnlColor(stock.unrealizedPnL);
        const sharesDisplay = isTW
          ? formatTwShares(stock.shares)
          : `${stock.shares.toLocaleString('en-US')} 股`;
        return `
          <tr style="border-bottom:1px solid #f3f4f6;">
            <td style="padding:8px 10px;">
              <div style="font-weight:700;color:#1f2937;">${esc(displaySymbol)}</div>
              ${stock.shortName ? `<div style="font-size:11px;color:#9ca3af;">${esc(stock.shortName)}</div>` : ''}
              <div style="font-size:11px;color:#9ca3af;">${sharesDisplay}${stock.platform ? ` · ${esc(stock.platform)}` : ''}</div>
              ${stock.priceAlert ? `<div style="font-size:11px;font-weight:700;color:#b45309;">🔔 ${stock.priceAlert.hit === 'above' ? '已達目標價' : '已跌破停損價'} ${esc(String(stock.priceAlert.target))}</div>` : ''}
            </td>
            <td style="padding:8px 10px;text-align:right;font-weight:600;color:#374151;">${priceDisplay}</td>
            <td style="padding:8px 10px;text-align:right;font-weight:600;color:${changeColor};">${fmtPct(stock.changePercent)}</td>
            <td style="padding:8px 10px;text-align:right;font-weight:600;color:#374151;">${fmt(stock.marketValueTWD)}</td>
            <td style="padding:8px 10px;text-align:right;font-weight:600;color:${pnlColor};">${stock.unrealizedPnL >= 0 ? '+' : ''}${fmt(stock.unrealizedPnL)}</td>
          </tr>
        `;
      }).join('')}
    </table>
  </div>
  ` : ''}

  <!-- ── 股利 ── -->
  ${data.dividends && (data.dividends.received.length > 0 || data.dividends.upcoming.length > 0) ? `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">💰 股利</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px;">
      <tr>
        <td style="padding:10px 14px;background:#f0fdf4;border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">本月已除息（${data.dividends.received.length} 筆）</div>
          <div style="font-size:16px;font-weight:700;color:#059669;">${fmt(Math.round(data.dividends.receivedTotal))}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:10px 14px;background:#eef2ff;border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">未來 30 天預計（${data.dividends.upcoming.length} 筆）</div>
          <div style="font-size:16px;font-weight:700;color:#4f46e5;">≈ ${fmt(Math.round(data.dividends.upcomingTotal))}</div>
        </td>
      </tr>
    </table>
    ${data.dividends.upcoming.length > 0 ? `
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 10px;text-align:left;color:#6b7280;font-weight:600;">除息日</th>
        <th style="padding:8px 10px;text-align:left;color:#6b7280;font-weight:600;">標的</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">每股</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">預計金額</th>
      </tr>
      ${data.dividends.upcoming.map(d => `
        <tr>
          <td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;">${esc(d.exDate)}${d.announced ? '' : ' <span style="color:#9ca3af;">(預估)</span>'}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;">${esc(d.name ?? d.symbol)} <span style="color:#9ca3af;">${esc(d.symbol)}</span></td>
          <td style="padding:6px 10px;text-align:right;border-bottom:1px solid #f3f4f6;">${d.dividendPerShare ?? '未公告'}</td>
          <td style="padding:6px 10px;text-align:right;border-bottom:1px solid #f3f4f6;font-weight:600;">${d.amountTWD !== null ? fmt(Math.round(d.amountTWD)) : '—'}</td>
        </tr>
      `).join('')}
    </table>
    <p style="font-size:11px;color:#9ca3af;margin:6px 0 0;">日期為除息日，台股通常約一個月後入帳；預估依去年同期除息推算。</p>
    ` : ''}
  </div>
  ` : ''}

  <!-- ── 質押維持率 ── -->
  ${data.pledgeRatioData && data.pledgeRatioData.length > 0 ? `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">🔒 質押狀況</div>
    ${data.pledgeRatioData.map(p => {
      const statusText = p.isRed ? '危險' : p.isYellow ? '警戒' : '安全';
      const statusColor = pledgeColor(p.isRed, p.isYellow);
      const badgeBg = p.isRed ? '#fee2e2' : p.isYellow ? '#fef3c7' : '#d1fae5';
      const borderColor = p.isRed ? '#fecaca' : p.isYellow ? '#fde68a' : '#a7f3d0';
      const bufferColor = p.isRed ? C_RED : C_GREEN;
      const bufferBg = p.isRed ? '#fef2f2' : '#f0fdf4';
      const bufferLabel = p.isRed ? '追繳缺口' : '安全緩衝';
      const bufferDesc = p.isRed
        ? `擔保品市值低於追繳門檻的差額，需補充此金額才能回到追繳線 (${PLEDGE_CALL_RATIO}%)。`
        : `擔保品市值跌超過此金額後，維持率將低於 ${PLEDGE_CALL_RATIO}% 並觸發追繳。數字越大代表越安全。`;
      const bufferValue = p.isRed
        ? `-${p.shortage.toLocaleString('en-US')}`
        : `+${p.buffer.toLocaleString('en-US')}`;
      return `
      <div style="border:1px solid ${borderColor};border-radius:12px;padding:18px;margin-bottom:12px;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
          <tr>
            <td style="vertical-align:middle;">
              <span style="display:inline-block;font-size:11px;font-weight:700;padding:3px 10px;border-radius:20px;background:${badgeBg};color:${statusColor};">${statusText}</span>
              <span style="font-size:13px;font-weight:600;color:#374151;margin-left:8px;">質押維持率</span>
              <span style="font-size:11px;color:#9ca3af;background:#f3f4f6;padding:2px 8px;border-radius:20px;margin-left:6px;">${esc(p.platform)}</span>
            </td>
            <td style="text-align:right;vertical-align:middle;">
              <span style="font-size:26px;font-weight:700;color:${p.totalCollateralValueTWD > 0 ? statusColor : '#d1d5db'};">${p.totalCollateralValueTWD > 0 ? p.ratio.toFixed(1) + '%' : '—'}</span>
            </td>
          </tr>
        </table>
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="padding:10px 12px;background:#f9fafb;border-radius:8px;vertical-align:top;width:32%;">
              <div style="font-size:10px;color:#9ca3af;margin-bottom:3px;">擔保品市值</div>
              <div style="font-size:13px;font-weight:700;color:#1f2937;">${p.totalCollateralValueTWD.toLocaleString('en-US')}</div>
              <div style="font-size:10px;color:#9ca3af;">TWD</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:10px 12px;background:#f9fafb;border-radius:8px;vertical-align:top;width:32%;">
              <div style="font-size:10px;color:#9ca3af;margin-bottom:3px;">融資借款</div>
              <div style="font-size:13px;font-weight:700;color:#1f2937;">${p.totalBorrowValue.toLocaleString('en-US')}</div>
              <div style="font-size:10px;color:#9ca3af;">TWD</div>
            </td>
            <td style="width:8px;"></td>
            <td style="padding:10px 12px;border-radius:8px;vertical-align:top;width:32%;background:${bufferBg};">
              <div style="font-size:10px;color:#9ca3af;margin-bottom:3px;">${bufferLabel}</div>
              <div style="font-size:13px;font-weight:700;color:${bufferColor};">${bufferValue}</div>
              <div style="font-size:10px;color:#9ca3af;">TWD</div>
              <div style="font-size:10px;color:#9ca3af;margin-top:4px;line-height:1.4;">${bufferDesc}</div>
            </td>
          </tr>
        </table>
      </div>
      `;
    }).join('')}
  </div>
  ` : ''}

  <!-- Footer -->
  <div style="padding:24px 28px;margin-top:16px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">
      此信件由資產羅盤系統自動產生 · ${dateStr}
    </p>
    <p style="font-size:10px;color:#9ca3af;margin:8px 0 0;text-align:center;line-height:1.5;">
      ${esc(QUOTE_SOURCE_NOTICE)}<br>${esc(INVESTMENT_DISCLAIMER)}<br>如不想再收到報表，請至網站「設定」將自動寄送改為「不自動寄送」。
    </p>
  </div>

</div>
</body>
</html>
  `.trim();
  return raw.replace(/>\s+</g, '><');
}

export function buildPledgeAlertHtml(data: {
  isDanger: boolean;
  platformName: string;
  ratio: number;
  pledgeData: { platform: string; ratio: number; borrowValue: number; collateralValue: number }[];
}): string {
  const { isDanger, platformName, ratio, pledgeData } = data;
  const headerColor = isDanger ? '#dc2626' : '#d97706';
  const headerBg = isDanger ? '#fef2f2' : '#fffbeb';
  const borderColor = isDanger ? '#fecaca' : '#fde68a';
  const dateStr = new Date().toLocaleDateString('zh-TW', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  });
  const ratioColor = (r: number) => { const st = pledgeStatusOf(r); return st === 'danger' ? '#dc2626' : st === 'warn' ? '#d97706' : '#059669'; };

  const rows = pledgeData.map(p => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 4px;border-bottom:1px solid #e5e7eb;">
      <span style="font-size:13px;color:#374151;">${esc(p.platform)}</span>
      <span style="font-size:14px;font-weight:700;color:${ratioColor(p.ratio)};">${p.ratio > 0 ? p.ratio.toFixed(1) + '%' : '—'}</span>
    </div>
  `).join('');

  return `<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:600px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
  <div style="background:${headerBg};border-bottom:3px solid ${borderColor};padding:24px 28px;">
    <div style="font-size:20px;font-weight:700;color:${headerColor};">${isDanger ? '⚠️ 緊急：質押維持率已低於追繳線' : '⚡ 注意：質押維持率進入警戒區'}</div>
    <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">${dateStr}</p>
  </div>
  <div style="padding:24px 28px;">
    <p style="font-size:15px;color:#374151;margin:0 0 12px;">您的質押帳戶 <strong>${esc(platformName)}</strong> 維持率已${isDanger ? `低於追繳線 ${PLEDGE_CALL_RATIO}%` : `低於警戒線 ${PLEDGE_WARN_RATIO}%`}，目前為 <strong style="color:${headerColor};">${ratio.toFixed(1)}%</strong>。</p>
    <p style="font-size:14px;color:#374151;margin:0 0 20px;">${isDanger ? '⚠️ 請立即補繳擔保品或部分還款，以避免被處分擔保品。' : `建議適時補繳擔保品或部分還款，避免跌破追繳線 ${PLEDGE_CALL_RATIO}%。`}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:16px;">
      <div style="font-size:13px;font-weight:700;color:#374151;margin-bottom:12px;">各平台質押狀況</div>
      ${rows}
    </div>
  </div>
  <div style="padding:16px 28px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">此信件由資產羅盤自動產生 · ${dateStr}</p>
    <p style="font-size:10px;color:#9ca3af;margin:8px 0 0;text-align:center;line-height:1.5;">本提醒僅供參考，可能因報價延遲或系統問題而延遲或未送達，請以券商正式通知為準。${esc(QUOTE_SOURCE_NOTICE)}</p>
  </div>
</div>
</body>
</html>`;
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
  const fmt = (n: number) => `NT$ ${Math.round(n).toLocaleString('en-US')}`;
  const dateStr = new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const total = items.reduce((s, d) => s + (d.amountTWD ?? 0), 0);
  const rows = items.map(d => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${esc(d.exDate)}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${esc(d.name ?? d.symbol)} <span style="color:#9ca3af;">${esc(d.symbol)}</span>${d.announced ? '' : ' <span style="color:#9ca3af;">(預估)</span>'}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;">${d.dividendPerShare ?? '未公告'}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;color:#059669;">${d.amountTWD !== null ? fmt(d.amountTWD) : '—'}</td>
    </tr>`).join('');
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:600px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
  <div style="background:#ecfdf5;border-bottom:3px solid #a7f3d0;padding:24px 28px;">
    <div style="font-size:20px;font-weight:700;color:#047857;">💰 即將除息提醒</div>
    <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">${dateStr}</p>
  </div>
  <div style="padding:24px 28px;">
    <p style="font-size:14px;color:#374151;margin:0 0 16px;">以下持股將在近日除息，預計可領約 <strong style="color:#047857;">${fmt(total)}</strong>（以目前持股估算）。除息日前一個交易日收盤仍持有才有權領息。</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 6px;text-align:left;color:#6b7280;font-weight:600;">除息日</th>
        <th style="padding:8px 6px;text-align:left;color:#6b7280;font-weight:600;">標的</th>
        <th style="padding:8px 6px;text-align:right;color:#6b7280;font-weight:600;">每股</th>
        <th style="padding:8px 6px;text-align:right;color:#6b7280;font-weight:600;">預計金額</th>
      </tr>
      ${rows}
    </table>
  </div>
  <div style="padding:16px 28px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">此信件由資產羅盤自動產生 · 可在「設定」關閉除息提醒</p>
    <p style="font-size:10px;color:#9ca3af;margin:8px 0 0;text-align:center;line-height:1.5;">除息資料取自證交所／櫃買中心／Yahoo Finance，「預估」為依去年同期推算，實際以公司公告為準。</p>
  </div>
</div>
</body>
</html>`;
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
  const fmt = (n: number) => `NT$ ${Math.round(n).toLocaleString('en-US')}`;
  const dateStr = new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const total = items.reduce((s, i) => s + i.amount, 0);
  const when = (d: number) => (d < 0 ? `<span style="color:#dc2626;font-weight:700;">逾期 ${-d} 天</span>` : d === 0 ? '<span style="color:#d97706;font-weight:700;">今天</span>' : `${d} 天後`);
  const rows = items.map(i => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${esc(i.dueDate)}<br><span style="font-size:11px;">${when(i.daysLeft)}</span></td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${i.kind === 'card' ? '信用卡' : '保費'}｜${esc(i.name)}${i.note ? ` <span style="color:#9ca3af;">${esc(i.note)}</span>` : ''}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;">${fmt(i.amount)}</td>
    </tr>`).join('');
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:600px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
  <div style="background:#f0f9ff;border-bottom:3px solid #bae6fd;padding:24px 28px;">
    <div style="font-size:20px;font-weight:700;color:#0369a1;">🧾 繳費提醒</div>
    <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">${dateStr}</p>
  </div>
  <div style="padding:24px 28px;">
    <p style="font-size:14px;color:#374151;margin:0 0 16px;">以下帳單即將到期，合計 <strong style="color:#0369a1;">${fmt(total)}</strong>。繳完後請到資產羅盤按「已繳」，就不會再收到這筆提醒。</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 6px;text-align:left;color:#6b7280;font-weight:600;">到期日</th>
        <th style="padding:8px 6px;text-align:left;color:#6b7280;font-weight:600;">項目</th>
        <th style="padding:8px 6px;text-align:right;color:#6b7280;font-weight:600;">金額</th>
      </tr>
      ${rows}
    </table>
  </div>
  <div style="padding:16px 28px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">此信件由資產羅盤自動產生 · 可在「設定」關閉繳費提醒</p>
  </div>
</div>
</body>
</html>`;
}

/** 到價提醒信 */
export function priceAlertSubject(hits: PriceAlertHit[]): string {
  const first = hits[0];
  const name = first.name ?? first.symbol;
  const what = first.hit === 'above' ? '達到目標價' : '跌破停損價';
  return hits.length === 1 ? `[到價提醒] ${name} ${what} ${first.target}` : `[到價提醒] ${name} 等 ${hits.length} 檔觸發`;
}

export function buildPriceAlertHtml(hits: PriceAlertHit[]): string {
  const dateStr = new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const price = (n: number, c: string) => `${c === 'USD' ? '$' : 'NT$'}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const rows = hits.map(h => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;">${esc(h.name ?? h.symbol)} <span style="color:#9ca3af;">${esc(h.symbol)}</span></td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;font-weight:700;color:${h.hit === 'above' ? '#dc2626' : '#059669'};">${h.hit === 'above' ? '達到目標價' : '跌破停損價'}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;">${price(h.target, h.currency)}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:700;">${price(h.price, h.currency)}</td>
    </tr>`).join('');
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:600px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
  <div style="background:#fffbeb;border-bottom:3px solid #fde68a;padding:24px 28px;">
    <div style="font-size:20px;font-weight:700;color:#b45309;">🔔 到價提醒</div>
    <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">${dateStr}</p>
  </div>
  <div style="padding:24px 28px;">
    <p style="font-size:14px;color:#374151;margin:0 0 16px;">以下持股觸及您設定的目標價或停損價：</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 6px;text-align:left;color:#6b7280;font-weight:600;">標的</th>
        <th style="padding:8px 6px;text-align:left;color:#6b7280;font-weight:600;">狀態</th>
        <th style="padding:8px 6px;text-align:right;color:#6b7280;font-weight:600;">設定價</th>
        <th style="padding:8px 6px;text-align:right;color:#6b7280;font-weight:600;">目前價</th>
      </tr>
      ${rows}
    </table>
    <p style="font-size:12px;color:#6b7280;margin:16px 0 0;">同一個價位只會通知一次；價格回到區間外後再次觸發會重新通知。</p>
  </div>
  <div style="padding:16px 28px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">此信件由資產羅盤自動產生 · 可在「設定」關閉到價提醒</p>
    <p style="font-size:10px;color:#9ca3af;margin:8px 0 0;text-align:center;line-height:1.5;">每日排程檢查一次，價格可能延遲，請以券商報價為準。${esc(QUOTE_SOURCE_NOTICE)}</p>
  </div>
</div>
</body>
</html>`;
}
