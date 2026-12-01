"use client";

import { useState, type ReactNode } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface SectionHintProps {
  title: string;
  children: ReactNode;
}

/** 區塊標題旁的「?」按鈕，點開顯示簡短的白話說明，降低新手的理解門檻 */
export function SectionHint({ title, children }: SectionHintProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`p-1 rounded-md transition-colors ${open ? 'text-indigo-600 bg-indigo-50' : 'text-gray-300 hover:text-indigo-500 hover:bg-gray-50'}`}
        aria-label={`${title}說明`}
        aria-expanded={open}
      >
        <HelpCircle className="w-4 h-4" />
      </button>
      {open && (
        <div className="basis-full order-last mt-2 relative bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-3 pr-9 text-xs leading-relaxed text-indigo-900 font-normal">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute top-2 right-2 p-1 text-indigo-300 hover:text-indigo-600"
            aria-label="關閉說明"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          {children}
        </div>
      )}
    </>
  );
}
