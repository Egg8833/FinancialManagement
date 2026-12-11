"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { HelpCircle } from 'lucide-react';
import { GLOSSARY, type GlossaryKey } from '../../lib/glossary';

/**
 * 理財名詞小提示：文字加上虛線底線，滑鼠滑過、點一下或用鍵盤選到都會顯示白話解釋。
 * 用法：<Term k="維持率" /> 或 <Term k="SWR">安全提領率</Term>
 */
export function Term({ k, children }: { k: GlossaryKey; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const lastPointer = useRef('');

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
      // 只有滑鼠算「滑過」:手指點擊也會觸發 enter,會和 click 互相抵銷而什麼都不顯示
      onPointerEnter={e => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setOpen(false); }}
    >
      <button
        type="button"
        onClick={e => {
          // 放在 label 裡時,不要順便把游標移到輸入框
          e.preventDefault();
          e.stopPropagation();
          setOpen(o => lastPointer.current === 'mouse' || !o);
        }}
        onPointerDown={e => { lastPointer.current = e.pointerType; }}
        onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}
        className="underline decoration-dotted decoration-gray-400 underline-offset-4 cursor-help"
        aria-expanded={open}
      >
        {children ?? k}
        <HelpCircle aria-hidden className="inline-block w-3 h-3 ml-0.5 -mt-0.5 text-gray-400" />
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
