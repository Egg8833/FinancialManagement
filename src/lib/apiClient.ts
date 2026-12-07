/**
 * 前端呼叫自家 /api 的共用函式。
 * - apiFetch:失敗(非 2xx)丟 ApiError,訊息優先用伺服器回傳的 error
 * - apiTry:任何失敗(含網路錯誤、中止)都回傳 null,給「拿不到就算了」的查詢用
 * 查詢參數一律經 apiUrl 編碼,不要自己拼字串。
 */

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export type Query = Record<string, string | number | boolean | undefined | null>;

/** 組出 /api 網址;值為 undefined / null 的參數略過 */
export function apiUrl(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null) params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/** 伺服器錯誤格式有兩種:{ error: '訊息' } 與 { error: { message } } */
function errorMessage(body: unknown, status: number): string {
  const err = (body as { error?: unknown } | null)?.error;
  if (typeof err === 'string' && err) return err;
  const msg = (err as { message?: unknown } | undefined)?.message;
  if (typeof msg === 'string' && msg) return msg;
  return `API 錯誤(${status})`;
}

export type ApiInit = Omit<RequestInit, 'body'> & { query?: Query; json?: unknown };

export async function apiFetch<T = unknown>(path: string, init: ApiInit = {}): Promise<T> {
  const { query, json, headers, ...rest } = init;
  const res = await fetch(apiUrl(path, query), {
    ...rest,
    headers: json !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(errorMessage(body, res.status), res.status);
  return body as T;
}

export async function apiTry<T = unknown>(path: string, init?: ApiInit): Promise<T | null> {
  try {
    return await apiFetch<T>(path, init);
  } catch {
    return null;
  }
}

/* ── 常用端點 ── */

export type HistoryBar = { date: string; close: number };

/** 日 K 收盤價;失敗回傳 null */
export function fetchHistoryBars(symbol: string, period1: string, period2: string, signal?: AbortSignal) {
  return apiTry<HistoryBar[]>('/api/history', { query: { symbol, period1, period2 }, signal });
}

/** 報價(多檔逗號分隔);失敗丟 ApiError */
export function fetchQuotes<T = Record<string, unknown>>(symbols: string[]) {
  return apiFetch<T>('/api/quote', { query: { symbols: symbols.join(',') } });
}
