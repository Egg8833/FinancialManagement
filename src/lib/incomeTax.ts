import { compareDividendTax, type DividendTaxResult } from './dividendTax';

/** 綜合所得稅主要扣除額。財政部每年 11、12 月公告下一年度,公告後在 RULES 加一筆即可 */
export interface TaxRules {
  /** 民國年度(所得年度) */
  rocYear: number;
  /** 免稅額(每人) */
  exemption: number;
  /** 受扶養未成年子女的免稅額是否加 50%(所得稅法 115.8.21 修正,自 115 年度起) */
  minorChildBonus: boolean;
  /** 標準扣除額 */
  standardSingle: number;
  standardMarried: number;
  /** 薪資所得特別扣除額(每人,以薪資為上限) */
  salaryDeduction: number;
  /** 儲蓄投資特別扣除額(存款利息等,每戶) */
  savingsDeduction: number;
  /** 列舉:人身保險費每人上限 */
  insurancePerPerson: number;
  /** 列舉:自用住宅購屋借款利息上限(須先減除儲蓄投資特別扣除額) */
  mortgageInterestCap: number;
}

/** 由舊到新。115 年度:財政部 114.11.27 台財稅字第 11404664070 號公告 */
const RULES: TaxRules[] = [
  {
    rocYear: 114, exemption: 97_000, minorChildBonus: false, standardSingle: 131_000, standardMarried: 262_000, salaryDeduction: 218_000,
    savingsDeduction: 270_000, insurancePerPerson: 24_000, mortgageInterestCap: 300_000,
  },
  {
    rocYear: 115, exemption: 101_000, minorChildBonus: true, standardSingle: 136_000, standardMarried: 272_000, salaryDeduction: 227_000,
    savingsDeduction: 270_000, insurancePerPerson: 24_000, mortgageInterestCap: 300_000,
  },
];

/** 已公告的最新所得年度(西元) */
export const LATEST_TAX_YEAR = RULES[RULES.length - 1].rocYear + 1911;

/** 某所得年度(西元)適用的規定;尚未公告的年度沿用最新一年,太早的年度用最舊一年 */
export function taxRulesFor(year: number): TaxRules {
  return RULES.findLast(r => r.rocYear <= year - 1911) ?? RULES[0];
}

export interface IncomeTaxInput {
  /** 本人、配偶全年薪資 */
  salary: number;
  spouseSalary: number;
  married: boolean;
  /** 受扶養親屬人數 */
  dependents: number;
  /** 其中未成年子女人數 */
  minorChildren: number;
  /** 年滿 70 歲人數(本人、配偶、受扶養直系尊親屬),免稅額加 50% */
  seniors: number;
  /** 全年存款利息 */
  interestIncome: number;
  /** 全年國內股利(合併或分開計稅另外比較) */
  dividends: number;
  /** 全年人身保險費(本人、配偶、受扶養親屬) */
  insurancePremiums: number;
  /** 全年自用住宅房貸利息 */
  mortgageInterest: number;
  /** 其他列舉扣除(醫藥生育、捐贈等) */
  otherItemized: number;
}

export interface IncomeTaxResult {
  people: number;
  exemptions: number;
  salaryDeduction: number;
  savingsDeduction: number;
  standard: number;
  itemized: { insurance: number; mortgage: number; other: number; total: number };
  useItemized: boolean;
  /** 採用的一般扣除額(標準或列舉,取高者) */
  deduction: number;
  /** 列舉比標準多扣多少(負數表示標準較多) */
  itemizedGain: number;
  /** 股利以外的綜合所得淨額 */
  netIncome: number;
  /** 股利合併 / 分開計稅比較(結果即為預估應納稅額) */
  dividend: DividendTaxResult;
  /** 預估應納稅額(取股利較省的方式;負數為可退稅) */
  tax: number;
}

const clamp0 = (n: number) => Math.max(0, n);

/** 綜所稅粗估:未含基本生活費差額、身障/幼兒/長照等特別扣除與最低稅負制 */
export function estimateIncomeTax(input: IncomeTaxInput, year: number): IncomeTaxResult {
  const r = taxRulesFor(year);
  const dependents = clamp0(Math.floor(input.dependents));
  const people = 1 + (input.married ? 1 : 0) + dependents;
  const minors = Math.min(clamp0(Math.floor(input.minorChildren)), dependents);
  const seniors = Math.min(clamp0(Math.floor(input.seniors)), people - minors);
  const raised = seniors + (r.minorChildBonus ? minors : 0);
  const exemptions = (people + raised * 0.5) * r.exemption;
  const salaryDeduction = Math.min(clamp0(input.salary), r.salaryDeduction)
    + (input.married ? Math.min(clamp0(input.spouseSalary), r.salaryDeduction) : 0);
  const interest = clamp0(input.interestIncome);
  const savingsDeduction = Math.min(interest, r.savingsDeduction);

  const insurance = Math.min(clamp0(input.insurancePremiums), r.insurancePerPerson * people);
  const mortgage = Math.min(clamp0(clamp0(input.mortgageInterest) - savingsDeduction), r.mortgageInterestCap);
  const other = clamp0(input.otherItemized);
  const itemizedTotal = insurance + mortgage + other;
  const standard = input.married ? r.standardMarried : r.standardSingle;
  const useItemized = itemizedTotal > standard;
  const deduction = Math.max(standard, itemizedTotal);

  const gross = clamp0(input.salary) + (input.married ? clamp0(input.spouseSalary) : 0) + interest;
  const netIncome = clamp0(gross - exemptions - deduction - salaryDeduction - savingsDeduction);
  const dividend = compareDividendTax(netIncome, clamp0(input.dividends));

  return {
    people, exemptions, salaryDeduction, savingsDeduction, standard,
    itemized: { insurance, mortgage, other, total: itemizedTotal },
    useItemized, deduction, itemizedGain: itemizedTotal - standard,
    netIncome, dividend,
    tax: Math.min(dividend.combinedTax, dividend.separateTax),
  };
}

/** 名稱看起來像自用住宅房貸(預設勾選用) */
export const looksLikeMortgage = (name: string) => /房|屋|宅|mortgage/i.test(name);
