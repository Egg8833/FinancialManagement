"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 延後渲染 children,讓首屏先畫出來:
 * - 預設:捲到附近才渲染(例如圖表:首屏不下載、不執行 recharts)
 * - idle:另外在瀏覽器閒置時就渲染(首屏下方的一般內容:不必捲動也很快出現,螢幕報讀與搜尋都找得到)
 * 渲染前顯示 fallback(高度要與內容相近,避免版面跳動)。不支援 IntersectionObserver 的瀏覽器直接渲染。
 */
export function LoadWhenVisible({ children, fallback, rootMargin = '300px', idle = false }: {
  children: ReactNode;
  fallback: ReactNode;
  rootMargin?: string;
  idle?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const show = () => setVisible(true);
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { show(); io.disconnect(); }
    }, { rootMargin });
    io.observe(el);
    let idleId: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (idle) {
      if ('requestIdleCallback' in window) idleId = requestIdleCallback(show, { timeout: 2000 });
      else timer = setTimeout(show, 500);
    }
    return () => {
      io.disconnect();
      if (idleId !== undefined) cancelIdleCallback(idleId);
      if (timer) clearTimeout(timer);
    };
  }, [rootMargin, idle]);

  return <div ref={ref}>{visible ? children : fallback}</div>;
}
