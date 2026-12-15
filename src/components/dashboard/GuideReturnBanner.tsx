"use client";

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, PartyPopper } from 'lucide-react';

const KEY = 'compass-guide-return';

/** 從新手入門清單前往其他頁時記下來,做完後才顯示「回總覽看下一步」 */
export function markGuideReturn() {
  try { sessionStorage.setItem(KEY, '1'); } catch { /* 隱私模式等無法寫入:不顯示提示即可 */ }
}

const cameFromGuide = () => {
  try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; }
};

/**
 * 從新手入門清單過來、而且這一步已經做好時,在頁面上方提示回總覽繼續下一步。
 * 不是從清單來的人不會看到。
 */
export function GuideReturnBanner({ done, text }: { done: boolean; text: string }) {
  const [active, setActive] = useState(cameFromGuide);
  if (!active || !done) return null;
  const clear = () => {
    try { sessionStorage.removeItem(KEY); } catch { /* 同上 */ }
    setActive(false);
  };
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
      <PartyPopper className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-medium text-emerald-900">{text}</p>
      <Link
        href="/"
        onClick={clear}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
      >
        做好了！下一步 <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
