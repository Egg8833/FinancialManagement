import { describe, it, expect } from 'vitest';
import { buildPledgeAlertHtml } from './alertEmails';
import { generateAssetReportHtml, reportSubject } from './reportEmail';
import { escapeHtml, htmlToText, formatTwShares } from './mailFormat';

describe('buildPledgeAlertHtml', () => {
  it('danger 等級會標示「緊急」與平台名稱、比率', () => {
    const html = buildPledgeAlertHtml({
      isDanger: true,
      platformName: '元大',
      ratio: 150.5,
      pledgeData: [{ platform: '元大', ratio: 150.5, borrowValue: 1000000, collateralValue: 1505000 }],
    });
    expect(html).toContain('緊急');
    expect(html).toContain('元大');
    expect(html).toContain('150.5%');
  });

  it('warning 等級不含「緊急」字樣,含「注意」', () => {
    const html = buildPledgeAlertHtml({
      isDanger: false,
      platformName: '國泰',
      ratio: 190,
      pledgeData: [{ platform: '國泰', ratio: 190, borrowValue: 500000, collateralValue: 950000 }],
    });
    expect(html).toContain('注意');
    expect(html).not.toContain('緊急');
  });
});

describe('質押警示信門檻文字與畫面一致(130% 追繳線 / 166% 警戒線)', () => {
  const data = (isDanger: boolean, ratio: number) => ({
    isDanger, platformName: '元大', ratio,
    pledgeData: [{ platform: '元大', ratio, borrowValue: 1, collateralValue: 1 }],
  });

  it('danger 提及追繳線 130%,不再出現 167%', () => {
    const html = buildPledgeAlertHtml(data(true, 120));
    expect(html).toContain('130%');
    expect(html).not.toContain('167%');
  });

  it('warning 提及警戒線 166%,不再出現 200%', () => {
    const html = buildPledgeAlertHtml(data(false, 150));
    expect(html).toContain('166%');
    expect(html).not.toContain('200%');
  });
});

describe('質押警示信的追繳價', () => {
  const base = { platform: '元大', ratio: 150, borrowValue: 1_000_000, collateralValue: 1_500_000 };
  const build = (pledgeData: Parameters<typeof buildPledgeAlertHtml>[0]['pledgeData']) =>
    htmlToText(buildPledgeAlertHtml({ isDanger: false, platformName: '元大', ratio: 150, pledgeData }));

  it('列出再跌多少會被追繳,以及每檔的現價與追繳價', () => {
    const text = build([{
      ...base,
      callPrices: { dropPct: 13.333, holdings: [{ symbol: '2330.TW', name: '台積電', price: 1500, callPrice: 1300 }] },
    }]);
    expect(text).toContain('再跌 13.3% 會碰到追繳線 130%');
    expect(text).toMatch(/台積電.*1,500.*1,300/);
  });

  it('已低於追繳線的平台沒有追繳價,不顯示這一段', () => {
    expect(build([{ ...base, callPrices: null }])).not.toContain('追繳價');
  });

  it('有擔保品查不到報價時註明是以成本估計', () => {
    expect(build([{ ...base, unquoted: ['6488.TWO'] }])).toContain('6488 暫時查不到報價，先以買進成本估計');
  });
});

describe('資產報表', () => {
  const report = (over: object) => htmlToText(generateAssetReportHtml({
    totalAssets: 1, totalLiabilities: 0, netWorth: 1, totalMonthlyIncome: 0, totalMonthlyExpense: 0, monthlyNetCashFlow: 0,
    usdToTwd: 32, combinedAssets: [], combinedLiabilities: [], loans: [], pledgeItems: [], stockItems: [],
    generatedAt: '2026-12-10T17:00:00Z', ...over,
  }));

  it('標題不寫「每週」(月報與手動寄送也用同一封),日期用台灣時區', () => {
    const text = report({});
    expect(text).not.toContain('每週');
    expect(text).toContain('2026年12月11日'); // UTC 12/10 17:00 = 台灣 12/11 01:00
  });

  it('還沒設定擔保品的平台:標示「未設定」,不寫危險與追繳缺口', () => {
    const text = report({ pledgeRatioData: [{
      platform: '永豐', ratio: 0, totalBorrowValue: 300_000, totalCollateralValueTWD: 0, buffer: 0, shortage: 0, isRed: false, isYellow: false,
    }] });
    expect(text).toContain('未設定');
    expect(text).not.toMatch(/危險|安全|追繳缺口/);
  });

  it('查不到報價的持股現價與漲跌幅顯示「—」,不寫 0', () => {
    const text = report({ stockItems: [{
      symbol: '2330.TW', shares: 1000, avgCost: 500_000, currentPrice: 0, currency: 'TWD', changePercent: 0,
      marketValueTWD: 500_000, costBasis: 500_000, unrealizedPnL: 0, unrealizedPnLPct: 0,
    }] });
    expect(text).toMatch(/1 張\s+— — 500,000 —/);
  });
});

describe('HTML 跳脫(防止使用者輸入的文字注入信件 HTML)', () => {
  const payload = (name: string) => ({
    totalAssets: 1, totalLiabilities: 0, netWorth: 1,
    totalMonthlyIncome: 0, totalMonthlyExpense: 0, monthlyNetCashFlow: 0, usdToTwd: 32,
    combinedAssets: [{ title: name, items: [{ name, amount: 1 }] }],
    combinedLiabilities: [{ name, description: name, amount: 1 }],
    loans: [{ name, bank: name, principal: 1, interestRate: 1, monthlyPayment: 1, remainingPeriods: 1 }],
    pledgeItems: [],
    stockItems: [{
      symbol: name, shortName: name, platform: name, shares: 1, avgCost: 1, currentPrice: 1, currency: 'TWD',
      changePercent: 0, marketValueTWD: 1, costBasis: 1, unrealizedPnL: 0, unrealizedPnLPct: 0,
    }],
    pledgeRatioData: [{
      platform: name, ratio: 200, totalBorrowValue: 1, totalCollateralValueTWD: 2, buffer: 0, shortage: 0, isRed: false, isYellow: false,
    }],
    budgetAlerts: [{ category: name, spent: 2, budget: 1, ratio: 2 }],
    generatedAt: new Date().toISOString(),
  });

  it('類別預算:列出超支與快用完的類別,沒有時不出現區塊', () => {
    const html = generateAssetReportHtml({
      ...payload('x'),
      budgetAlerts: [
        { category: '餐飲', spent: 5500, budget: 5000, ratio: 1.1 },
        { category: '娛樂', spent: 925, budget: 1000, ratio: 0.925 },
      ],
    });
    expect(html).toContain('類別預算');
    expect(html).toContain('餐飲');
    expect(html).toContain('已超支');
    expect(html).toContain('已用 92%');
    expect(generateAssetReportHtml({ ...payload('x'), budgetAlerts: [] })).not.toContain('類別預算');
  });

  it('escapeHtml 跳脫 & < > " \'', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('資產報表中所有使用者文字欄位都被跳脫', () => {
    const html = generateAssetReportHtml(payload('<script>alert(1)</script>'));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('質押警示信的平台名稱被跳脫', () => {
    const html = buildPledgeAlertHtml({
      isDanger: true, platformName: '<img src=x>', ratio: 150,
      pledgeData: [{ platform: '<img src=x>', ratio: 150, borrowValue: 1, collateralValue: 1 }],
    });
    expect(html).not.toContain('<img src=x>');
  });
});

describe('純文字版本與主旨(降低被判為垃圾郵件)', () => {
  it('htmlToText 去除標籤與樣式、保留段落與表格列換行、還原跳脫字元', () => {
    const text = htmlToText(
      '<html><head><style>.a{color:red}</style></head><body><h1>資產報表</h1>'
      + '<table><tr><td>淨資產</td><td>NT$ 1,000</td></tr><tr><td>A &amp; B</td><td>&lt;x&gt;</td></tr></table>'
      + '<p>第一段<br>第二行</p></body></html>');
    // 不可殘留 HTML 標籤或 CSS(注意:&lt;x&gt; 還原後的 <x> 是正常文字)
    expect(text).not.toMatch(/<\/?(html|head|body|style|h1|table|tr|td|p|br)\b|color:red/);
    expect(text).toContain('資產報表');
    expect(text).toContain('淨資產 NT$ 1,000');
    expect(text).toContain('A & B <x>');
    expect(text).toContain('第一段\n第二行');
  });

  it('實際的資產報表也能轉成可讀的純文字,含關鍵數字', () => {
    const html = generateAssetReportHtml({
      totalAssets: 12_345_678, totalLiabilities: 0, netWorth: 12_345_678,
      totalMonthlyIncome: 0, totalMonthlyExpense: 0, monthlyNetCashFlow: 0, usdToTwd: 32,
      combinedAssets: [{ title: '流動資金', items: [{ name: '活存', amount: 100 }] }],
      combinedLiabilities: [], loans: [], pledgeItems: [], stockItems: [],
      generatedAt: new Date().toISOString(),
    });
    const text = htmlToText(html);
    expect(text).toContain('12,345,678');
    expect(text).toContain('活存');
    expect(text).not.toMatch(/<[a-z/]/i);
  });

  it('reportSubject 沒有 emoji,日期為台灣時間', () => {
    // UTC 12/1 16:30 = 台灣 12/2 00:30
    const subject = reportSubject(new Date('2026-12-01T16:30:00Z'));
    expect(subject).toBe('資產羅盤 資產報表 2026/12/2');
    expect(subject).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('formatTwShares', () => {
  it('零股、整張、張加零股', () => {
    expect(formatTwShares(200)).toBe('200 股');
    expect(formatTwShares(3000)).toBe('3 張');
    expect(formatTwShares(1500)).toBe('1 張 500 股');
    expect(formatTwShares(12000)).toBe('12 張');
  });
});
