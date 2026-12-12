"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 捲到附近才渲染 children(例如圖表):首屏不下載、不執行用不到的大型套件(recharts),
 * 讓首屏文字先畫出來。進入視窗前顯示 fallback(高度要與內容相近,避免版面跳動)。
 * 不支援 IntersectionObserver 的瀏覽器直接渲染。
 */
export function LoadWhenVisible({ children, fallback, rootMargin = '300px' }: {
  children: ReactNode;
  fallback: ReactNode;
  rootMargin?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);

  return <div ref={ref}>{visible ? children : fallback}</div>;
}
