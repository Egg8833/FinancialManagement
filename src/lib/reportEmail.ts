import { PLEDGE_CALL_RATIO } from './pledgeCalc';
import { INVESTMENT_DISCLAIMER, QUOTE_SOURCE_NOTICE } from './siteInfo';
import { dateStrInTimeZone } from './dateUtils';
import type { DividendOutlook } from './dividendOutlook';
import type { BudgetUsage } from './categoryBudget';
import {
  escapeHtml as esc, emailUnquotedNote, emailDate, emailMoney, formatTwShares,
  C_RED, C_YELLOW, C_GREEN, twPnlColor, fmtPct, fmtInt,
} from './mailFormat';

/* ── 資產報表:每個區塊一個函式,沒有資料的區塊回傳空字串 ── */

/** 資產報表信的主旨。不放 emoji(提高垃圾郵件分數);日期用台灣時區(伺服器在 UTC) */
export function reportSubject(now: Date = new Date()): string {
  const [y, m, d] = dateStrInTimeZone(now).split('-').map(Number);
  return `資產羅盤 資產報表 ${y}/${m}/${d}`;
}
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

export type ReportPledgeItem = {
  name: string;
  protocol: string;
  value: number;
  apy: number;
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
  /** 查不到報價、先以成本估計的擔保品代號 */
  unquoted?: string[];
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
  pledgeItems: ReportPledgeItem[];
  stockItems: ReportStockItem[];
  pledgeRatioData?: ReportPledgeRatio[];
  /** 股利概況(排程有查到除息資料時才有) */
  dividends?: DividendOutlook;
  /** 本月已快用完或超支的類別預算 */
  budgetAlerts?: BudgetUsage[];
  usdToTwd: number;
  generatedAt: string;
};
function reportHeader(dateStr: string): string {
  return `
  <div style="background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:32px 28px;color:#fff;">
    <div style="font-size:11px;opacity:0.7;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">Compass Asset Report</div>
    <h1 style="margin:0 0 4px 0;font-size:22px;">📊 資產狀況報表</h1>
    <p style="margin:0;font-size:13px;opacity:0.85;">${dateStr}</p>
  </div>`;
}

/** 淨資產獨立一列、總資產與總負債並排:三格並排在手機上放不下,右側會被切掉 */
function reportKpis(data: ReportPayload): string {
  const tile = (label: string, value: number, bg: string, color: string, size: number, attr = '') => `
        <td ${attr} style="padding:14px 16px;background:${bg};border-radius:10px;vertical-align:top;">
          <div style="font-size:11px;color:#6b7280;font-weight:600;">${label}</div>
          <div style="font-size:${size}px;font-weight:700;color:${color};margin-top:4px;">${emailMoney(value)}</div>
        </td>`;
  return `
  <div style="padding:24px 28px 0;">
    <table style="width:100%;border-collapse:collapse;">
      <tr>${tile('淨資產', data.netWorth, '#eef2ff', '#4f46e5', 24, 'colspan="3"')}</tr>
      <tr><td colspan="3" style="height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr>
        ${tile('總資產', data.totalAssets, '#f0fdf4', '#059669', 16, 'width="49%"')}
        <td style="width:8px;"></td>
        ${tile('總負債', data.totalLiabilities, '#fef2f2', '#dc2626', 16, 'width="49%"')}
      </tr>
    </table>
  </div>`;
}

/** 現金流顏色與 app 首頁一致:收入紅、支出綠(台灣慣例),結餘正數藍、負數紅 */
function reportCashflow(data: ReportPayload): string {
  const netColor = data.monthlyNetCashFlow >= 0 ? '#1d4ed8' : C_RED;
  return `
  <div style="padding:20px 28px 0;">
    <div style="background:#fafafa;border-radius:10px;padding:16px 20px;">
      <div style="font-size:13px;font-weight:700;color:#374151;margin-bottom:10px;">💰 每月現金流</div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr>
          <td style="padding:4px 0;color:#6b7280;">每月收入</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;color:${C_RED};">${emailMoney(data.totalMonthlyIncome)}</td>
        </tr>
        <tr>
          <td style="padding:4px 0;color:#6b7280;">每月支出</td>
          <td style="padding:4px 0;text-align:right;font-weight:600;color:${C_GREEN};">${emailMoney(data.totalMonthlyExpense)}</td>
        </tr>
        <tr style="border-top:1px solid #e5e7eb;">
          <td style="padding:8px 0 0;font-weight:700;color:#374151;">本月結餘</td>
          <td style="padding:8px 0 0;text-align:right;font-weight:700;color:${netColor};">${emailMoney(data.monthlyNetCashFlow)}</td>
        </tr>
      </table>${reportBudgets(data.budgetAlerts ?? [])}
    </div>
  </div>`;
}

/** 現金流區塊內:快用完或超支的類別預算 */
function reportBudgets(list: BudgetUsage[]): string {
  if (list.length === 0) return '';
  const rows = list.map(u => {
    const over = u.ratio >= 1;
    const color = over ? '#dc2626' : '#d97706';
    const label = over ? '已超支' : `已用 ${Math.floor(u.ratio * 100)}%`;
    return `
        <tr>
          <td style="padding:4px 0;color:#374151;">${esc(u.category)} <span style="color:${color};font-weight:600;">${label}</span></td>
          <td style="padding:4px 0;text-align:right;color:#6b7280;">${emailMoney(u.spent)} / ${emailMoney(u.budget)}</td>
        </tr>`;
  }).join('');
  return `
      <div style="font-size:12px;font-weight:700;color:#374151;margin:14px 0 6px;">🎯 類別預算</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">${rows}
      </table>`;
}

function reportAssets(data: ReportPayload): string {
  return `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">📦 資產明細</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${data.combinedAssets.map(cat => `
        <tr><td colspan="2" style="padding:8px 12px;background:#f3f4f6;font-weight:700;color:#374151;border-radius:6px;">${esc(cat.title)}</td></tr>
        ${cat.items.map(item => `
          <tr>
            <td style="padding:6px 12px;color:#4b5563;border-bottom:1px solid #f3f4f6;">${esc(item.name)}</td>
            <td style="padding:6px 12px;text-align:right;font-weight:600;color:#374151;border-bottom:1px solid #f3f4f6;">${emailMoney(item.amount)}</td>
          </tr>
        `).join('')}
      `).join('')}
    </table>
  </div>`;
}

function reportLiabilities(data: ReportPayload): string {
  return `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">📋 負債明細</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      ${data.combinedLiabilities.map(item => `
        <tr>
          <td style="padding:6px 12px;color:#4b5563;border-bottom:1px solid #f3f4f6;">
            ${esc(item.name)}
            ${item.description ? `<div style="font-size:11px;color:#9ca3af;">${esc(item.description)}</div>` : ''}
          </td>
          <td style="padding:6px 12px;text-align:right;font-weight:600;color:#dc2626;border-bottom:1px solid #f3f4f6;">${emailMoney(item.amount)}</td>
        </tr>
      `).join('')}
    </table>
  </div>`;
}

function reportLoans(data: ReportPayload): string {
  if (data.loans.length === 0) return '';
  return `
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
          <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #f3f4f6;">${fmtInt(loan.principal)}</td>
          <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #f3f4f6;">${fmtInt(loan.monthlyPayment)}</td>
          <td style="padding:6px 8px;text-align:right;border-bottom:1px solid #f3f4f6;">${loan.remainingPeriods} 期</td>
        </tr>
      `).join('')}
    </table>
  </div>`;
}

function reportStockRow(stock: ReportStockItem): string {
  const isTW = stock.symbol.endsWith('.TW') || stock.symbol.endsWith('.TWO');
  const displaySymbol = isTW ? stock.symbol.replace(/\.(TW|TWO)$/, '') : stock.symbol;
  // 查不到報價(現價 0):市值以成本計,現價、漲跌幅與損益不顯示 0
  const hasPrice = stock.currentPrice > 0;
  const priceDisplay = !hasPrice ? '—' : stock.currency === 'USD'
    ? `$${stock.currentPrice.toFixed(2)}`
    : `${stock.currentPrice.toLocaleString('en-US')}`;
  const sharesDisplay = isTW ? formatTwShares(stock.shares) : `${stock.shares.toLocaleString('en-US')} 股`;
  const pnlColor = twPnlColor(stock.unrealizedPnL);
  return `
          <tr style="border-bottom:1px solid #f3f4f6;">
            <td style="padding:8px 4px;">
              <div style="font-weight:700;color:#1f2937;">${esc(displaySymbol)}</div>
              ${stock.shortName ? `<div style="font-size:11px;color:#9ca3af;">${esc(stock.shortName)}</div>` : ''}
              <div style="font-size:11px;color:#9ca3af;">${sharesDisplay}${stock.platform ? ` · ${esc(stock.platform)}` : ''}</div>
              ${stock.priceAlert ? `<div style="font-size:11px;font-weight:700;color:#b45309;">🔔 ${stock.priceAlert.hit === 'above' ? '已達目標價' : '已跌破停損價'} ${esc(String(stock.priceAlert.target))}</div>` : ''}
            </td>
            <td style="padding:8px 4px;text-align:right;font-weight:600;color:#374151;">${priceDisplay}</td>
            <td style="padding:8px 4px;text-align:right;font-weight:600;color:${hasPrice ? twPnlColor(stock.changePercent) : '#9ca3af'};">${hasPrice ? fmtPct(stock.changePercent) : '—'}</td>
            <td style="padding:8px 4px;text-align:right;font-weight:600;color:#374151;">${fmtInt(stock.marketValueTWD)}</td>
            <td style="padding:8px 4px;text-align:right;font-weight:600;color:${hasPrice ? pnlColor : '#9ca3af'};">${hasPrice ? `${stock.unrealizedPnL >= 0 ? '+' : ''}${fmtInt(stock.unrealizedPnL)}` : '—'}</td>
          </tr>`;
}

function reportStocks(data: ReportPayload): string {
  if (data.stockItems.length === 0) return '';
  const totalStockValue = data.stockItems.reduce((s, i) => s + i.marketValueTWD, 0);
  const totalUnrealizedPnL = data.stockItems.reduce((s, i) => s + i.unrealizedPnL, 0);
  return `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">📈 持股資產狀況 <span style="font-size:11px;font-weight:400;color:#9ca3af;">市值與損益為台幣</span></div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px;">
      <tr>
        <td style="padding:10px 14px;background:#f0fdf4;border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">持股總市值</div>
          <div style="font-size:16px;font-weight:700;color:#059669;">${emailMoney(totalStockValue)}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:10px 14px;background:${totalUnrealizedPnL >= 0 ? '#fef2f2' : '#f0fdf4'};border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">未實現損益</div>
          <div style="font-size:16px;font-weight:700;color:${twPnlColor(totalUnrealizedPnL)};">${totalUnrealizedPnL >= 0 ? '+' : ''}${emailMoney(totalUnrealizedPnL)}</div>
        </td>
      </tr>
    </table>
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 4px;text-align:left;color:#6b7280;font-weight:600;">投資標的</th>
        <th style="padding:8px 4px;text-align:right;color:#6b7280;font-weight:600;">現價</th>
        <th style="padding:8px 4px;text-align:right;color:#6b7280;font-weight:600;">漲跌幅</th>
        <th style="padding:8px 4px;text-align:right;color:#6b7280;font-weight:600;">市值</th>
        <th style="padding:8px 4px;text-align:right;color:#6b7280;font-weight:600;">損益</th>
      </tr>
      ${data.stockItems.map(reportStockRow).join('')}
    </table>
  </div>`;
}

function reportDividends(data: ReportPayload): string {
  const d = data.dividends;
  if (!d || (d.received.length === 0 && d.upcoming.length === 0)) return '';
  return `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">💰 股利</div>
    <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:12px;">
      <tr>
        <td style="padding:10px 14px;background:#f0fdf4;border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">本月已除息（${d.received.length} 筆）</div>
          <div style="font-size:16px;font-weight:700;color:#059669;">${emailMoney(d.receivedTotal)}</div>
        </td>
        <td style="width:8px;"></td>
        <td style="padding:10px 14px;background:#eef2ff;border-radius:8px;vertical-align:top;width:50%;">
          <div style="font-size:11px;color:#6b7280;">未來 30 天預計（${d.upcoming.length} 筆）</div>
          <div style="font-size:16px;font-weight:700;color:#4f46e5;">≈ ${emailMoney(d.upcomingTotal)}</div>
        </td>
      </tr>
    </table>
    ${d.upcoming.length > 0 ? `
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 10px;text-align:left;color:#6b7280;font-weight:600;">除息日</th>
        <th style="padding:8px 10px;text-align:left;color:#6b7280;font-weight:600;">標的</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">每股</th>
        <th style="padding:8px 10px;text-align:right;color:#6b7280;font-weight:600;">預計金額</th>
      </tr>
      ${d.upcoming.map(u => `
        <tr>
          <td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;">${esc(u.exDate)}${u.announced ? '' : ' <span style="color:#9ca3af;">(預估)</span>'}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #f3f4f6;">${esc(u.name ?? u.symbol)} <span style="color:#9ca3af;">${esc(u.symbol)}</span></td>
          <td style="padding:6px 10px;text-align:right;border-bottom:1px solid #f3f4f6;">${u.dividendPerShare ?? '未公告'}</td>
          <td style="padding:6px 10px;text-align:right;border-bottom:1px solid #f3f4f6;font-weight:600;">${u.amountTWD !== null ? emailMoney(u.amountTWD) : '—'}</td>
        </tr>
      `).join('')}
    </table>
    <p style="font-size:11px;color:#9ca3af;margin:6px 0 0;">日期為除息日，台股通常約一個月後入帳；預估依去年同期除息推算。</p>
    ` : ''}
  </div>`;
}

function reportPledgeCard(p: ReportPledgeRatio): string {
  // 還沒設定擔保品(或都沒有報價):算不出維持率,不能標成危險或安全
  const hasCollateral = p.totalCollateralValueTWD > 0;
  const statusText = !hasCollateral ? (p.unquoted?.length ? '尚無報價' : '未設定擔保品') : p.isRed ? '危險' : p.isYellow ? '警戒' : '安全';
  const statusColor = !hasCollateral ? '#6b7280' : p.isRed ? C_RED : p.isYellow ? C_YELLOW : C_GREEN;
  const badgeBg = !hasCollateral ? '#f3f4f6' : p.isRed ? '#fee2e2' : p.isYellow ? '#fef3c7' : '#d1fae5';
  const borderColor = !hasCollateral ? '#e5e7eb' : p.isRed ? '#fecaca' : p.isYellow ? '#fde68a' : '#a7f3d0';
  const bufferColor = p.isRed ? C_RED : C_GREEN;
  const bufferBg = p.isRed ? '#fef2f2' : '#f0fdf4';
  const bufferLabel = p.isRed ? '追繳缺口' : '安全緩衝';
  const bufferDesc = p.isRed
    ? `擔保品市值低於追繳門檻的差額，需補充此金額才能回到追繳線 (${PLEDGE_CALL_RATIO}%)。`
    : `擔保品市值跌超過此金額後，維持率將低於 ${PLEDGE_CALL_RATIO}% 並觸發追繳。數字越大代表越安全。`;
  const bufferValue = p.isRed ? `-${fmtInt(p.shortage)}` : `+${fmtInt(p.buffer)}`;
  const stat = (label: string, value: string, color: string, bg: string) => `
            <td style="padding:10px 12px;background:${bg};border-radius:8px;vertical-align:top;width:${hasCollateral ? 32 : 49}%;">
              <div style="font-size:10px;color:#9ca3af;margin-bottom:3px;">${label}</div>
              <div style="font-size:13px;font-weight:700;color:${color};">${value}</div>
              <div style="font-size:10px;color:#9ca3af;">TWD</div>
            </td>`;
  return `
      <div style="border:1px solid ${borderColor};border-radius:12px;padding:18px;margin-bottom:12px;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
          <tr>
            <td style="vertical-align:middle;">
              <span style="display:inline-block;font-size:11px;font-weight:700;padding:3px 10px;border-radius:20px;background:${badgeBg};color:${statusColor};">${statusText}</span>
              <span style="font-size:13px;font-weight:600;color:#374151;margin-left:8px;">質押維持率</span>
              <span style="font-size:11px;color:#9ca3af;background:#f3f4f6;padding:2px 8px;border-radius:20px;margin-left:6px;">${esc(p.platform)}</span>${emailUnquotedNote(p.unquoted, hasCollateral)}
            </td>
            <td style="text-align:right;vertical-align:middle;">
              <span style="font-size:26px;font-weight:700;color:${hasCollateral ? statusColor : '#d1d5db'};">${hasCollateral ? p.ratio.toFixed(1) + '%' : '—'}</span>
            </td>
          </tr>
        </table>
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            ${stat('擔保品市值', hasCollateral ? fmtInt(p.totalCollateralValueTWD) : '—', '#1f2937', '#f9fafb')}
            <td style="width:8px;"></td>
            ${stat('融資借款', fmtInt(p.totalBorrowValue), '#1f2937', '#f9fafb')}
            ${hasCollateral ? `<td style="width:8px;"></td>${stat(bufferLabel, bufferValue, bufferColor, bufferBg)}` : ''}
          </tr>
        </table>
        ${hasCollateral ? `<p style="font-size:11px;color:#9ca3af;margin:8px 0 0;line-height:1.5;">${bufferLabel}：${bufferDesc}</p>` : ''}
      </div>`;
}

function reportPledge(data: ReportPayload): string {
  if (!data.pledgeRatioData?.length) return '';
  return `
  <div style="padding:20px 28px 0;">
    <div style="font-size:14px;font-weight:700;color:#374151;margin-bottom:12px;">🔒 質押狀況</div>
    ${data.pledgeRatioData.map(reportPledgeCard).join('')}
  </div>`;
}

function reportFooter(dateStr: string): string {
  return `
  <div style="padding:24px 28px;margin-top:16px;border-top:1px solid #e5e7eb;">
    <p style="font-size:11px;color:#9ca3af;margin:0;text-align:center;">
      此信件由資產羅盤系統自動產生 · ${dateStr}
    </p>
    <p style="font-size:10px;color:#9ca3af;margin:8px 0 0;text-align:center;line-height:1.5;">
      ${esc(QUOTE_SOURCE_NOTICE)}<br>${esc(INVESTMENT_DISCLAIMER)}<br>如不想再收到報表，請至網站「設定」將自動寄送改為「不自動寄送」。
    </p>
  </div>`;
}

export function generateAssetReportHtml(data: ReportPayload): string {
  const dateStr = emailDate(new Date(data.generatedAt || Date.now()));
  const raw = `
<!DOCTYPE html>
<html lang="zh-TW">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;">
<div style="max-width:660px;margin:20px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
${[
    reportHeader(dateStr),
    reportKpis(data),
    reportCashflow(data),
    reportAssets(data),
    reportLiabilities(data),
    reportLoans(data),
    reportStocks(data),
    reportDividends(data),
    reportPledge(data),
    reportFooter(dateStr),
  ].join('\n')}
</div>
</body>
</html>
  `.trim();
  return raw.replace(/>\s+</g, '><');
}
