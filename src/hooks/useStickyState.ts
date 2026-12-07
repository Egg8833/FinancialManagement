"use client";

import { useState, useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';

function readFromStorage<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const item = window.localStorage.getItem(key);
    return item !== null ? (JSON.parse(item) as T) : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function useStickyState<T>(defaultValue: T, key: string): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readFromStorage(key, defaultValue));

  useEffect(() => {
    try {
      const next = JSON.stringify(value);
      // 值沒變就不寫(避免與其他分頁的 storage 事件來回觸發)
      if (window.localStorage.getItem(key) !== next) window.localStorage.setItem(key, next);
    } catch {
      // storage full or unavailable
    }
  }, [key, value]);

  // 其他分頁改了同一個鍵:同步成最新值,避免本分頁之後以舊值覆寫
  const defaultRef = useRef(defaultValue);
  defaultRef.current = defaultValue;
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key && e.key !== null) return; // key 為 null 表示整個 storage 被清空
      setValue(readFromStorage(key, defaultRef.current));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  return [value, setValue];
}
