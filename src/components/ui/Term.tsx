"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GLOSSARY, type GlossaryKey } from '../../lib/glossary';

/**
 * 理財名詞小提示：文字加上虛線底線，滑過（桌機）或點一下（手機）顯示白話解釋。
 * 用法：<Term k="維持率" /> 或 <Term k="SWR">安全提領率</Term>
 */
export function Term({ k, children }: { k: GlossaryKey; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        className="underline decoration-dotted decoration-gray-400 underline-offset-4 cursor-help"
        aria-expanded={open}
      >
        {children ?? k}
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute z-40 left-1/2 -translate-x-1/2 top-full mt-2 w-64 max-w-[80vw] rounded-xl bg-gray-900 text-white text-xs font-normal leading-relaxed px-3 py-2 shadow-lg text-left whitespace-normal"
        >
          <span className="block font-semibold mb-0.5">{k}</span>
          {GLOSSARY[k]}
        </span>
      )}
    </span>
  );
}
