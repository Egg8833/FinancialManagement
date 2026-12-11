"use client";

import { useEffect, useEffectEvent } from 'react';

/** 開著的彈出視窗,最上層的在最後面;按 Esc 只關最上層那一個 */
const stack: symbol[] = [];

/** 按 Esc 時執行 onEscape(彈出視窗共用)。active 為 false 時不接收 */
export function useEscape(onEscape: () => void, active = true) {
  const handle = useEffectEvent(onEscape);
  useEffect(() => {
    if (!active) return;
    const id = Symbol('dialog');
    stack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || stack.at(-1) !== id) return;
      handle();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
    };
  }, [active]);
}
