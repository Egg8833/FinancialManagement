import type { Metadata } from 'next';
import { BrandLogo } from '../../../components/BrandLogo';
import { INVESTMENT_DISCLAIMER, SITE_DESCRIPTION, SITE_INFO, resolveSiteUrl } from '../../../lib/siteInfo';
import { VISITED_COOKIE, VISITED_MAX_AGE } from '../../../lib/landing';
import { SiteAnalytics } from '../../../components/SiteAnalytics';
import { analyticsEnabled } from '../../../lib/analytics';
import styles from './welcome.module.css';

/**
 * 首頁介紹頁:第一次來的訪客與搜尋引擎在「/」看到的內容(src/proxy.ts 改寫過來,網址仍是「/」)。
 * 純伺服器輸出,不載入 app 的程式,第一次開站就有內容可看。
 * 搜尋結果標題主打「資產管理、淨資產追蹤」,避開咻好工具站的計算器主題(股利稅、質押試算),兩站不互搶。
 * 描述與分享預覽沿用根 layout 的 SITE_DESCRIPTION。
 */
export const metadata: Metadata = {
  title: { absolute: '資產羅盤 Compass｜免費個人資產管理、淨資產追蹤' },
  alternates: { canonical: '/' },
};

/** 範例:一年 12 個月底的淨資產(萬元) */
const SAMPLE = [268, 274, 271, 283, 290, 286, 297, 305, 301, 312, 321, 328];
const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

const W = 560, H = 240, PAD_X = 8, PAD_TOP = 28, PAD_BOTTOM = 30;
const MIN = 260, MAX = 335;
const pointAt = (v: number, i: number) => ({
  x: PAD_X + (i * (W - PAD_X * 2)) / (SAMPLE.length - 1),
  y: PAD_TOP + ((MAX - v) * (H - PAD_TOP - PAD_BOTTOM)) / (MAX - MIN),
});
const POINTS = SAMPLE.map(pointAt);
const LINE = POINTS.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
const BASE_Y = H - PAD_BOTTOM + 8;
const AREA = `${LINE} L${POINTS.at(-1)!.x.toFixed(1)} ${BASE_Y} L${POINTS[0].x.toFixed(1)} ${BASE_Y} Z`;
const LAST = POINTS.at(-1)!;

/** 最近 6 個月的月變化(%) */
const RECENT = SAMPLE.slice(-6).map((v, i) => {
  const prev = SAMPLE[SAMPLE.length - 7 + i];
  return { month: MONTHS[MONTHS.length - 6 + i], pct: ((v - prev) / prev) * 100 };
});

const FEATURES: { name: string; text: string }[] = [
  { name: '資產與負債', text: '現金、存款、房貸、信貸都記在一起，一眼看到淨資產。' },
  { name: '台股與美股持倉', text: '自動更新報價與除息，算出含息報酬；股票質押也能追蹤維持率。' },
  { name: '每月收支', text: '固定收入和支出設定一次，之後每個月只要補上有變動的部分。' },
  { name: '財務健康分數', text: '從儲蓄率、預備金、負債比、投資配置打分數，告訴你先改善哪一項。' },
  { name: 'FIRE 與年度回顧', text: '估算離財務自由還要多久，年底回頭看這一年資產怎麼變化。' },
];

/** 兩種使用方式:並列說明、不主推登入(內容需與隱私權政策一致) */
const MODES: { name: string; tag: string; points: string[] }[] = [
  {
    name: '本機模式',
    tag: '預設・不用註冊',
    points: [
      '資料只存在這台裝置的瀏覽器，不會上傳到我們的伺服器。',
      '清除瀏覽器資料、換手機或換電腦，資料就不會跟過去。',
      '建議定期匯出 JSON 備份，換裝置時再匯入。',
    ],
  },
  {
    name: '登入模式',
    tag: '選用・Google 帳號',
    points: [
      '資料存在雲端資料庫（美國機房），手機和電腦登入同一個帳號都看得到。',
      '登入時帳號若是空的，會先問你要不要把這台裝置的資料帶進帳號；帳號已有資料就直接顯示雲端資料，兩邊不會合併。',
      '可以在「設定」刪除帳號，雲端資料會一併刪除。',
    ],
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: '一定要登入嗎？資料存在哪裡？',
    a: '不用。沒登入時資料只存在這台裝置的瀏覽器；想在多台裝置同步才需要用 Google 登入，登入後資料會存到雲端（美國機房）。',
  },
  {
    q: '清除瀏覽器資料或換手機，資料會不見嗎？',
    a: '本機模式會。請在「資料」選單匯出備份，到新裝置再匯入；或改用登入模式，讓資料存在雲端。',
  },
  {
    q: '我先用本機模式，之後才登入，資料會怎樣？',
    a: '如果帳號還是空的，系統會問你要不要把這台裝置的資料帶進帳號；帳號裡已經有資料時，會直接顯示雲端資料，這台裝置的資料不會合併進去，仍留在這個瀏覽器裡。',
  },
];

/** 用過網站但還沒有造訪紀錄的訪客(資料在瀏覽器裡):補上紀錄直接進 app,不必再按一次 */
const RETURNING_GUEST_SCRIPT = `(function(){try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i)||'';if(k.indexOf('app-')===0||k.indexOf('compass-')===0){document.cookie='${VISITED_COOKIE}=1; Max-Age=${VISITED_MAX_AGE}; Path=/; SameSite=Lax';location.replace('/');return;}}}catch(e){}})();`;

/** 搜尋引擎的結構化資料:免費的理財網頁應用 */
function structuredData(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: '資產羅盤 Compass',
    url: resolveSiteUrl(process.env),
    description: SITE_DESCRIPTION,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    inLanguage: 'zh-TW',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'TWD' },
  }).replace(/</g, '\\u003c');
}

export default function WelcomePage() {
  return (
    <div className={styles.page}>
      <script dangerouslySetInnerHTML={{ __html: RETURNING_GUEST_SCRIPT }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData() }} />
      <header className={styles.header}>
        <span className={styles.brand}>
          <BrandLogo className={styles.logo} />
          資產羅盤
        </span>
        <a href="/start?login=1" className={styles.headerLink}>已經有帳號？登入</a>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <h1 className={styles.title}>看清你的錢，<br />正往哪個方向走</h1>
            <p className={styles.lead}>
              {'把資產、負債、收支和台美股持倉記在同一個地方，每月留下一筆快照。資產羅盤幫你算出淨資產走勢與財務健康分數，不用再自己維護試算表。'}
            </p>
            <div className={styles.actions}>
              <a href="/start" className={styles.primary}>免費開始使用</a>
            </div>
            <p className={styles.note}>不用註冊，資料只存在這台裝置的瀏覽器；想跨裝置同步再登入即可。</p>
          </div>

          <figure className={styles.chart} aria-label="範例：一年的淨資產走勢，從 268 萬成長到 328 萬">
            <div className={styles.chartHead}>
              <span>淨資產</span>
              <strong>328 萬</strong>
              <span className={styles.up}>今年 +22.4%</span>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} aria-hidden="true">
              <defs>
                <linearGradient id="welcome-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#4f46e5" stopOpacity=".18" />
                  <stop offset="1" stopColor="#4f46e5" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map(f => (
                <line key={f} x1="0" x2={W} y1={PAD_TOP + f * (H - PAD_TOP - PAD_BOTTOM)} y2={PAD_TOP + f * (H - PAD_TOP - PAD_BOTTOM)} className={styles.grid} />
              ))}
              <path d={AREA} fill="url(#welcome-area)" />
              <path d={LINE} className={styles.line} pathLength={1} />
              <text x={PAD_X} y={H - 4} className={styles.axis}>1月</text>
              <text x={W - PAD_X} y={H - 4} className={styles.axis} textAnchor="end">12月</text>
              <circle cx={LAST.x} cy={LAST.y} r="7" className={styles.dotHalo} />
              <circle cx={LAST.x} cy={LAST.y} r="4" className={styles.dot} />
            </svg>
            <ol className={styles.months}>
              {RECENT.map(m => (
                <li key={m.month}>
                  <span>{m.month}</span>
                  <span className={m.pct >= 0 ? styles.up : styles.down}>
                    {m.pct >= 0 ? '▲' : '▼'} {Math.abs(m.pct).toFixed(1)}%
                  </span>
                </li>
              ))}
            </ol>
            <figcaption className={styles.caption}>範例資料。紅色是增加、綠色是減少，和台股看盤習慣一樣。</figcaption>
          </figure>
        </section>

        <section className={styles.section} aria-labelledby="welcome-features">
          <h2 id="welcome-features" className={styles.h2}>可以記錄什麼</h2>
          <dl className={styles.features}>
            {FEATURES.map(f => (
              <div key={f.name} className={styles.feature}>
                <dt>{f.name}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.section} aria-labelledby="welcome-data">
          <h2 id="welcome-data" className={styles.h2}>兩種用法，資料放在不同地方</h2>
          <div className={styles.modes}>
            {MODES.map(m => (
              <div key={m.name} className={styles.mode}>
                <p className={styles.modeHead}><strong>{m.name}</strong><span>{m.tag}</span></p>
                <ul>
                  {m.points.map(t => <li key={t}>{t}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="welcome-faq">
          <h2 id="welcome-faq" className={styles.h2}>常見問題</h2>
          <dl className={styles.features}>
            {FAQ.map(f => (
              <div key={f.q} className={styles.feature}>
                <dt>{f.q}</dt>
                <dd>{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.closing}>
          <p className={styles.closingText}>先用範例資料看看，覺得合用再輸入自己的數字。</p>
          <a href="/start" className={styles.primary}>免費開始使用</a>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>{INVESTMENT_DISCLAIMER}</p>
        <p className={styles.footerLinks}>
          <a href="/privacy">隱私權政策</a>
          <a href="/terms">服務條款</a>
          <a href={`mailto:${SITE_INFO.contactEmail}`}>聯絡我們：{SITE_INFO.contactEmail}</a>
          <a href={SITE_INFO.publisherUrl} target="_blank" rel="noopener">{SITE_INFO.publisherName}出品</a>
        </p>
      </footer>
      {analyticsEnabled() && <SiteAnalytics landing />}
    </div>
  );
}
