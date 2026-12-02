"use client";

import { useCallback, useEffect, useState } from 'react';
import {
  applyTheme, readThemePreference, resolveTheme, systemPrefersDark,
  THEME_STORAGE_KEY, type ThemePreference,
} from '../lib/theme';

const listeners = new Set<(p: ThemePreference) => void>();

/** 主題偏好(全站共用同一份;多個元件同時使用時會一起更新) */
export function useTheme() {
  const [preference, setPref] = useState<ThemePreference>(() =>
    typeof window === 'undefined' ? 'system' : readThemePreference());
  const [systemDark, setSystemDark] = useState(() => systemPrefersDark());

  useEffect(() => {
    listeners.add(setPref);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => {
      listeners.delete(setPref);
      mq.removeEventListener('change', onChange);
    };
  }, []);

  const resolved = resolveTheme(preference, systemDark);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    if (isDark !== (resolved === 'dark')) applyTheme(resolved);
  }, [resolved]);

  const setPreference = useCallback((p: ThemePreference) => {
    try { localStorage.setItem(THEME_STORAGE_KEY, p); } catch { /* ignore */ }
    listeners.forEach(fn => fn(p));
  }, []);

  /** 淺色 ↔ 深色 直接切換(以目前實際顯示為準) */
  const toggle = useCallback(() => {
    setPreference(resolved === 'dark' ? 'light' : 'dark');
  }, [resolved, setPreference]);

  return { preference, resolved, setPreference, toggle };
}
