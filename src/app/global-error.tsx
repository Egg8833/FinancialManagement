'use client';

import { useEffect } from 'react';
import { reportError } from '../lib/errorReporting';

/** 根 layout 本身出錯時的備援畫面(取代整個 html,所以不能依賴全站樣式與元件) */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportError(error, { area: 'root' });
  }, [error]);

  return (
    <html lang="zh-TW">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: 32, textAlign: 'center', background: '#fff', color: '#111' }}>
        <h1 style={{ fontSize: 18 }}>頁面發生錯誤</h1>
        <p style={{ fontSize: 14, color: '#555' }}>你的資料沒有遺失。請重試，若問題持續請重新整理頁面。</p>
        <button onClick={reset} style={{ marginTop: 16, padding: '8px 16px', borderRadius: 8, border: 0, background: '#4f46e5', color: '#fff' }}>
          重試
        </button>
      </body>
    </html>
  );
}
