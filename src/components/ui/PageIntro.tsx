"use client";

import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Lightbulb, X, HelpCircle } from 'lucide-react';
import { useStickyState } from '../../hooks/useStickyState';
import { pageIntroKey } from '../../lib/onboardingKeys';

interface PageIntroProps {
  /** 每頁唯一的 key，用於記住使用者是否已關閉 */
  id: string;
  title: string;
  /** 「這頁可以幫你做什麼」的重點條列 */
  points: ReactNode[];
  /** 選填的快速開始提示（例如「先從新增第一筆固定收入開始」） */
  tip?: ReactNode;
}

/**
 * 各功能頁頂端的簡短介紹卡：只有第一次來時展開，之後(或按了關閉)縮成「這頁怎麼用？」小按鈕，
 * 主要按鈕與列表不會一直被推到第二屏；隨時可再打開。
 */
export function PageIntro({ id, title, points, tip }: PageIntroProps) {
  const [dismissed, setDismissed] = useStickyState<boolean>(false, pageIntroKey(id));
  const [seen, setSeen] = useStickyState<boolean>(false, `${pageIntroKey(id)}-seen`);
  // 以進頁當下為準:這次是第一次來才展開,下次再來就收合
  const [firstVisit] = useState(!seen);
  const [reopened, setReopened] = useState(false);
  useEffect(() => { if (!seen) setSeen(true); }, [seen, setSeen]);
  // 手機先只顯示標題列,點了才展開,避免說明佔掉半個畫面
  const [openOnPhone, setOpenOnPhone] = useState(false);

  if ((dismissed || !firstVisit) && !reopened) {
    return (
      <button
        onClick={() => setReopened(true)}
        className="mb-4 inline-flex items-center gap-1 py-1 text-xs text-gray-500 hover:text-indigo-600 transition-colors"
      >
        <HelpCircle className="w-3.5 h-3.5" /> 這頁怎麼用？
      </button>
    );
  }

  return (
    <div className="mb-6 relative bg-indigo-50/60 border border-indigo-100 rounded-2xl px-4 py-3 sm:px-5 sm:py-4 pr-10 sm:pr-10">
      <button
        onClick={() => { setDismissed(true); setReopened(false); }}
        className="absolute top-3 right-3 p-1 text-indigo-300 hover:text-indigo-600 rounded-lg"
        aria-label="收起說明"
        title="收起說明"
      >
        <X className="w-4 h-4" />
      </button>
      <p className="hidden sm:flex items-center gap-2 text-sm font-bold text-indigo-900">
        <Lightbulb className="w-4 h-4 text-indigo-500" /> {title}
      </p>
      <button
        onClick={() => setOpenOnPhone(o => !o)}
        aria-expanded={openOnPhone}
        className="sm:hidden w-full flex items-center gap-2 text-sm font-bold text-indigo-900 text-left"
      >
        <Lightbulb className="w-4 h-4 text-indigo-500" /> {title}
        <ChevronDown className={`w-4 h-4 text-indigo-400 transition-transform ${openOnPhone ? 'rotate-180' : ''}`} />
      </button>
      <div className={openOnPhone ? '' : 'hidden sm:block'}>
      <ul className="mt-2 space-y-1 text-[13px] text-indigo-900/80 leading-relaxed list-disc pl-5">
        {points.map((p, i) => <li key={i}>{p}</li>)}
      </ul>
      {tip && <p className="mt-2 text-[13px] text-indigo-700 font-medium">👉 {tip}</p>}
      </div>
    </div>
  );
}
