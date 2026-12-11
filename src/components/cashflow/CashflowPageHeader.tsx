"use client";
import { Download, Settings2 } from 'lucide-react';
import { MonthNavigator } from './MonthNavigator';
import { MonthlySummaryCard } from './MonthlySummaryCard';
import type { MonthCashflow } from '../../lib/cashflowCalc';
import { PageIntro } from '../ui/PageIntro';
import { Term } from '../ui/Term';

interface Props {
  year: number;
  month: number;
  onPrev: () => void;
  onNext: () => void;
  /** 顯示中月份的收支(含固定/一次性/自動帶入明細) */
  cf: MonthCashflow;
  activeTab: 'flow' | 'category' | 'annual';
  onTabChange: (tab: 'flow' | 'category' | 'annual') => void;
  /** 匯出顯示中年度的收支明細 CSV */
  onExport: () => void;
}

export function CashflowPageHeader({
  year, month, onPrev, onNext,
  cf,
  activeTab, onTabChange, onExport,
}: Props) {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">收支管理</h1>
          <p className="text-sm text-gray-500 mt-1">記錄固定收支與本月一次性項目</p>
        </div>
        <MonthNavigator year={year} month={month} onPrev={onPrev} onNext={onNext} />
      </div>

      <PageIntro
        id="cashflow"
        title="這頁可以幫你做什麼？"
        points={[
          <>登錄每月<b>固定收入</b>（薪水）與<b>固定支出</b>（房租、伙食、保險），之後每個月自動帶入，不用重填。</>,
          <>偶發的收入或花費（年終、旅遊）記在「本月一次性項目」，只影響當月。</>,
          <>系統會算出 <Term k="儲蓄率" /> 與 <Term k="緊急預備金" />，並在「類別分析」看出錢都花到哪裡，還能替各類別設定月預算。</>,
          <>房貸、信貸等每月還款會自動從「負債」頁帶入支出，保單頁的保費也會在繳費月份自動列入，不需重複填寫。</>,
        ]}
        tip="先從新增一筆固定收入（薪水）開始，再加上 3～5 項主要支出就夠了。"
      />

      <MonthlySummaryCard
        cf={cf}
      />

      <div className="flex items-center gap-1.5 sm:gap-2 mb-6">
        <div className="flex sm:gap-1 p-1 bg-gray-100 rounded-xl">
          {(['flow', 'category', 'annual'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => onTabChange(tab)}
              className={`px-2.5 sm:px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
                activeTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab === 'flow' ? '本月收支' : tab === 'category' ? '類別分析' : '年度總覽'}
            </button>
          ))}
        </div>
        <button
          aria-label="管理類別"
          onClick={() => onTabChange('category')}
          className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-200 hover:border-gray-300 rounded-xl transition-colors bg-white"
        >
          <Settings2 className="w-4 h-4" />
          <span className="hidden sm:inline">管理類別</span>
        </button>
        <button
          aria-label={`匯出 ${year} 年收支 CSV`}
          title={`匯出 ${year} 年收支明細(CSV,可用 Excel 開啟)`}
          onClick={onExport}
          className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-200 hover:border-gray-300 rounded-xl transition-colors bg-white"
        >
          <Download className="w-4 h-4" />
          <span className="hidden sm:inline">匯出 CSV</span>
        </button>
      </div>
    </>
  );
}
