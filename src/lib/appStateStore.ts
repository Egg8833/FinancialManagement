import { ConflictError, type EntityRepository } from '../repositories/types';

/** 通用鍵值狀態:對應 /api/user/state 的一列(id = 設定鍵名,value = 任意形狀) */
export interface StateEntry {
  id: string;
  value: unknown;
}

export type AppStateStatus = 'loading' | 'ready' | 'error';

export interface AppStateSnapshot {
  status: AppStateStatus;
  map: Record<string, unknown>;
}

export interface AppStateStoreOptions {
  /** 版本衝突(其他裝置改過)且無法自動合併;store 已自動重新載入 */
  onConflict?: () => void;
  /** 其他寫入失敗;store 已自動還原為伺服器最後確認的值 */
  onError?: (e: unknown) => void;
  /** 首次載入失敗(已標記 error、禁止寫入) */
  onLoadError?: (e: unknown) => void;
  /** 載入完成前先顯示的值(例如上次的本機快取);只供顯示,status 仍為 loading、拒絕寫入 */
  initialMap?: Record<string, unknown>;
}

/** 以 JSON 內容比較兩個值(參考不同但內容相同視為相同) */
/** 物件鍵依字母排序後序列化:雲端 jsonb 會重排鍵的順序,不能讓順序差異被當成「值變了」 */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
    const obj = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(obj).sort().map(k => [k, obj[k]]));
  });
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  try {
    return stableJson(a) === stableJson(b);
  } catch {
    return false;
  }
}

/**
 * 雲端模式的 app_state 鍵值 store(與 React 無關,便於測試)。
 *
 * 不變式:
 * - 只有 status === 'ready'(確實載入成功)時才接受寫入;載入中/載入失敗一律拒絕,
 *   避免把尚未載入時的預設值寫回雲端、覆蓋使用者的真實資料。
 * - 寫入為樂觀更新;map 立即同步更新,所以連續的函式型更新會以最新值為基礎。
 * - 失敗時只在「這是該鍵最新一次寫入」時才還原,避免舊請求的失敗蓋掉較新的值。
 * - updateValue 遇到版本衝突時,以重新載入後的雲端值重算並重送一次(兩台裝置同時改不會丟資料)。
 */
export function createAppStateStore(repo: EntityRepository<StateEntry>, opts: AppStateStoreOptions = {}) {
  let snapshot: AppStateSnapshot = { status: 'loading', map: opts.initialMap ?? {} };
  let confirmed: Record<string, unknown> = {};
  let existingKeys = new Set<string>();
  const latestSeq = new Map<string, number>();
  /** 各鍵送出中的寫入數;重新載入時保留這些鍵的樂觀值,避免被雲端舊值蓋回 */
  const inflight = new Map<string, number>();
  let seq = 0;
  let loadGen = 0;
  const listeners = new Set<() => void>();

  const set = (next: AppStateSnapshot) => {
    snapshot = next;
    listeners.forEach(l => l());
  };

  let latestLoad: Promise<void> = Promise.resolve();

  /**
   * 載入雲端資料。重疊呼叫時只套用最後一次的結果;較舊的呼叫會等最新一次完成才 resolve,
   * 呼叫端 await 之後看到的一定是最新狀態(衝突重算依賴這點)。
   */
  function load(): Promise<void> {
    const gen = ++loadGen;
    const run = (async () => {
      try {
        const entries = await repo.getAll();
        if (gen !== loadGen) return latestLoad;
        const map: Record<string, unknown> = {};
        for (const e of entries) map[e.id] = e.value;
        confirmed = { ...map };
        existingKeys = new Set(Object.keys(map));
        for (const [k, n] of inflight) {
          if (n > 0 && k in snapshot.map) { map[k] = snapshot.map[k]; existingKeys.add(k); }
        }
        set({ status: 'ready', map });
      } catch (e) {
        if (gen !== loadGen) return latestLoad;
        // 已載入過(重新載入失敗)就保留現有資料;首次載入失敗則標記 error 並禁止寫入
        if (snapshot.status !== 'ready') {
          set({ status: 'error', map: {} });
          opts.onLoadError?.(e);
        }
      }
    })();
    latestLoad = run;
    return run;
  }

  /**
   * 送出一筆寫入。rebase 有值時,版本衝突(其他裝置改過同一鍵)會先重新載入,
   * 再以最新的雲端值重算一次並重送(只重試一次),而不是直接丟掉這次修改。
   */
  async function commit(key: string, value: unknown, rebase?: () => unknown): Promise<boolean> {
    if (snapshot.status !== 'ready') return false;
    // 與雲端已確認的值相同、也沒有同鍵寫入在途:不必送出(例如背景同步算出的結果沒變)
    if (!inflight.has(key) && key in confirmed && sameJson(confirmed[key], value)) return true;

    const mySeq = ++seq;
    latestSeq.set(key, mySeq);
    set({ ...snapshot, map: { ...snapshot.map, [key]: value } });

    const entry: StateEntry = { id: key, value };
    const isNew = !existingKeys.has(key);
    existingKeys.add(key); // 之後的寫入改走 update(repo 會依序執行同一 id 的請求)

    inflight.set(key, (inflight.get(key) ?? 0) + 1);
    const settle = () => {
      const n = (inflight.get(key) ?? 1) - 1;
      if (n > 0) inflight.set(key, n); else inflight.delete(key);
    };
    try {
      await (isNew ? repo.create(entry) : repo.update(entry));
      settle();
      confirmed[key] = value;
      return true;
    } catch (e) {
      settle();
      if (isNew && !(key in confirmed)) existingKeys.delete(key);
      if (e instanceof ConflictError) {
        await load();
        // 之後已有同鍵的新寫入:交給那筆處理,這筆不再重送
        if (latestSeq.get(key) !== mySeq) return false;
        if (rebase && snapshot.status === 'ready') return commit(key, rebase());
        opts.onConflict?.();
        return false;
      }
      if (latestSeq.get(key) === mySeq) {
        const map = { ...snapshot.map };
        if (key in confirmed) map[key] = confirmed[key]; else delete map[key];
        set({ ...snapshot, map });
      }
      opts.onError?.(e);
      return false;
    }
  }

  /** 直接寫入整個值;衝突時以雲端為準(重新載入、放棄這次寫入) */
  function setValue(key: string, value: unknown): Promise<boolean> {
    return commit(key, value);
  }

  /** 以目前值計算新值;衝突時以最新雲端值重算後重送一次,不會蓋掉其他裝置的修改 */
  function updateValue(key: string, updater: (prev: unknown) => unknown, defaultValue: unknown): Promise<boolean> {
    const current = () => (key in snapshot.map ? snapshot.map[key] : defaultValue);
    return commit(key, updater(current()), () => updater(current()));
  }

  return {
    load,
    setValue,
    updateValue,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export type AppStateStore = ReturnType<typeof createAppStateStore>;
