import { createTtlCache } from '../lib/ttlCache';

/**
 * 兩層快取:L1 = 本實例記憶體,L2 = Upstash Redis(所有伺服器實例共用)。
 *
 * Vercel 是 serverless,流量大時會同時開多個實例、冷啟動也會清空記憶體;
 * 只靠記憶體快取時,每個實例都會各自向 Yahoo 查一次。加上 Redis 後,
 * 全站同一筆資料在 TTL 內只查一次。
 *
 * 未設定 Redis 環境變數(本機開發、測試)時只用記憶體,行為與原本相同。
 * Redis 連線失敗或逾時一律不影響功能:記錄錯誤後退回記憶體快取。
 *
 * 過期資料在 Redis 會再保留一段時間(keepMs),供上游失敗時回傳舊資料。
 */

type Entry<V> = { v: V; exp: number };
export type CacheHit<V> = { value: V; fresh: boolean };

const REDIS_TIMEOUT_MS = 1500;
const KEY_PREFIX = 'compass:v1:';

function redisConfig(): { url: string; token: string } | null {
  // Upstash 直接建立的變數名稱,或 Vercel Marketplace 整合自動注入的 KV_* 名稱
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

let lastErrorLog = 0;
function logRedisError(e: unknown) {
  // 避免 Redis 掛掉時每個請求都刷一行 log
  const now = Date.now();
  if (now - lastErrorLog < 60_000) return;
  lastErrorLog = now;
  console.error('[shared-cache] redis failed, using memory only:', e instanceof Error ? e.message : String(e));
}

/** 以 Upstash REST pipeline 執行多個指令,回傳各指令結果 */
async function redisPipeline(commands: (string | number)[][]): Promise<unknown[] | null> {
  const cfg = redisConfig();
  if (!cfg || commands.length === 0) return null;
  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = (await res.json()) as { result?: unknown; error?: string }[];
    return rows.map(r => {
      if (r.error) throw new Error(r.error);
      return r.result;
    });
  } catch (e) {
    logRedisError(e);
    return null;
  }
}

function parseEntry<V>(raw: unknown): Entry<V> | null {
  if (typeof raw !== 'string') return null;
  try {
    const e = JSON.parse(raw) as Entry<V>;
    return typeof e?.exp === 'number' && 'v' in e ? e : null;
  } catch {
    return null;
  }
}

export function createSharedCache<V>({
  namespace, maxEntries, ttlMs, keepMs = ttlMs + Math.max(ttlMs, 60 * 60_000),
}: {
  /** Redis key 前綴,各快取不可重複 */
  namespace: string;
  /** 記憶體快取上限 */
  maxEntries: number;
  /** 資料新鮮的時間 */
  ttlMs: number;
  /** Redis 保留時間(含過期後供備援的時間),預設 ttl + max(ttl, 1 小時) */
  keepMs?: number;
}) {
  const local = createTtlCache<V>({ maxEntries, ttlMs });
  const redisKey = (key: string) => `${KEY_PREFIX}${namespace}:${key}`;

  async function getMany(keys: string[]): Promise<Map<string, CacheHit<V>>> {
    const out = new Map<string, CacheHit<V>>();
    const needRemote: string[] = [];
    for (const key of keys) {
      const hit = local.get(key);
      if (hit) out.set(key, hit);
      if (!hit?.fresh) needRemote.push(key);
    }
    if (needRemote.length === 0) return out;

    const rows = await redisPipeline([['MGET', ...needRemote.map(redisKey)]]);
    const values = Array.isArray(rows?.[0]) ? (rows[0] as unknown[]) : [];
    const now = Date.now();
    needRemote.forEach((key, i) => {
      const entry = parseEntry<V>(values[i]);
      if (!entry) return;
      const localHit = out.get(key);
      // 本機已有資料且 Redis 那筆也過期時,保留本機的(兩者都是舊資料)
      if (entry.exp <= now && localHit) return;
      local.set(key, entry.v, entry.exp);
      out.set(key, { value: entry.v, fresh: now < entry.exp });
    });
    return out;
  }

  /** entries 第三個元素可指定該筆的新鮮期限(毫秒),未指定用 ttlMs */
  async function setMany(entries: [key: string, value: V, entryTtlMs?: number][]): Promise<void> {
    if (entries.length === 0) return;
    const now = Date.now();
    const commands = entries.map(([key, value, entryTtlMs = ttlMs]) => {
      const exp = now + entryTtlMs;
      local.set(key, value, exp);
      const keep = Math.max(keepMs, entryTtlMs);
      return ['SET', redisKey(key), JSON.stringify({ v: value, exp } satisfies Entry<V>), 'PX', keep];
    });
    await redisPipeline(commands);
  }

  return {
    getMany,
    setMany,
    async get(key: string): Promise<CacheHit<V> | undefined> {
      return (await getMany([key])).get(key);
    },
    set(key: string, value: V): Promise<void> {
      return setMany([[key, value]]);
    },
  };
}
