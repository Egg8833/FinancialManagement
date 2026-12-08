export class ConflictError extends Error {
  constructor(message = '資料已在其他裝置修改') { super(message); }
}

export interface EntityRepository<T extends { id: string }> {
  getAll(): Promise<T[]>;
  create(entity: T): Promise<void>;
  update(entity: T): Promise<void>;
  remove(id: string): Promise<void>;
  replaceAll(entities: T[]): Promise<void>;
  /** 同步快照,僅 local 實作提供;用於避免訪客模式初載出現 loading 閃爍。 */
  getAllSync?(): T[];
  /** local 實作的 localStorage 鍵;其他分頁改動此鍵時(storage 事件)重新載入 */
  storageKey?: string;
  /** remote 實作:上次的本機快取(只供載入中顯示),見 lib/cloudCache */
  getCached?(): T[] | undefined;
  /** remote 實作:載入成功後寫回本機快取用的名稱 */
  cacheKey?: string;
}
