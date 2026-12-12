import { describe, it, expect, vi } from 'vitest';
import { createAppStateStore, type StateEntry } from './appStateStore';
import { ConflictError, type EntityRepository } from '../repositories/types';

function fakeRepo(initial: StateEntry[] = [], opts: { failLoad?: boolean } = {}) {
  const rows = new Map(initial.map(e => [e.id, e]));
  const repo = {
    getAll: vi.fn(async () => { if (opts.failLoad) throw new Error('down'); return [...rows.values()]; }),
    create: vi.fn(async (e: StateEntry) => { rows.set(e.id, e); }),
    update: vi.fn(async (e: StateEntry) => { rows.set(e.id, e); }),
    remove: vi.fn(async () => {}),
    replaceAll: vi.fn(async () => {}),
  } satisfies EntityRepository<StateEntry>;
  return { repo, rows };
}

describe('createAppStateStore', () => {
  it('尚未載入完成:not ready,且拒絕寫入(不會用預設值覆蓋雲端)', async () => {
    const { repo } = fakeRepo([{ id: 'fire', value: { age: 40 } }]);
    const store = createAppStateStore(repo);
    expect(store.getSnapshot().status).toBe('loading');
    expect(await store.setValue('fire', { age: 30 })).toBe(false);
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('載入失敗:status=error,仍拒絕寫入', async () => {
    const { repo } = fakeRepo([], { failLoad: true });
    const store = createAppStateStore(repo);
    await store.load();
    expect(store.getSnapshot().status).toBe('error');
    expect(await store.setValue('k', 1)).toBe(false);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('initialMap:載入前先顯示快取值,但仍拒絕寫入;載入後換成雲端值', async () => {
    const { repo } = fakeRepo([{ id: 'a', value: 'cloud' }]);
    const store = createAppStateStore(repo, { initialMap: { a: 'cached', stale: 1 } });
    expect(store.getSnapshot()).toEqual({ status: 'loading', map: { a: 'cached', stale: 1 } });
    expect(await store.setValue('a', 'x')).toBe(false);
    expect(repo.update).not.toHaveBeenCalled();
    await store.load();
    expect(store.getSnapshot()).toEqual({ status: 'ready', map: { a: 'cloud' } });
  });

  it('首次載入失敗:清掉快取值並呼叫 onLoadError', async () => {
    const { repo } = fakeRepo([], { failLoad: true });
    const onLoadError = vi.fn();
    const store = createAppStateStore(repo, { initialMap: { a: 1 }, onLoadError });
    await store.load();
    expect(store.getSnapshot()).toEqual({ status: 'error', map: {} });
    expect(onLoadError).toHaveBeenCalledWith(expect.any(Error));
  });

  it('載入後:既有鍵走 update,新鍵走 create', async () => {
    const { repo } = fakeRepo([{ id: 'a', value: 1 }]);
    const store = createAppStateStore(repo);
    await store.load();
    await store.setValue('a', 2);
    await store.setValue('b', 3);
    expect(repo.update).toHaveBeenCalledWith({ id: 'a', value: 2 });
    expect(repo.create).toHaveBeenCalledWith({ id: 'b', value: 3 });
    expect(store.getSnapshot().map).toEqual({ a: 2, b: 3 });
  });

  it('寫入的值與雲端已確認的值相同:不送出請求,直接回報成功', async () => {
    const { repo } = fakeRepo([{ id: 'divs', value: [{ id: 'auto-2330-2026-01-01', amount: 5 }] }]);
    const store = createAppStateStore(repo);
    await store.load();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(await store.setValue('divs', [{ id: 'auto-2330-2026-01-01', amount: 5 }])).toBe(true);
    expect(await store.updateValue('divs', prev => [...(prev as unknown[])], [])).toBe(true);
    expect(repo.update).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it('雲端回傳的物件鍵順序不同(Postgres jsonb 會重排)但內容相同:仍視為沒變,不送出', async () => {
    // jsonb 依鍵長度重排:id, date, type, shares, source, symbol...
    const { repo } = fakeRepo([{ id: 'divs', value: [{ id: 'a', date: '2026-01-01', type: 'cash', shares: 10, symbol: '2330.TW' }] }]);
    const store = createAppStateStore(repo);
    await store.load();
    expect(await store.setValue('divs', [{ id: 'a', symbol: '2330.TW', date: '2026-01-01', shares: 10, type: 'cash' }])).toBe(true);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('鍵順序無關,但陣列順序、巢狀內容不同仍算有變', async () => {
    const { repo } = fakeRepo([{ id: 'k', value: { list: [1, 2], nested: { a: 1, b: 2 } } }]);
    const store = createAppStateStore(repo);
    await store.load();
    await store.setValue('k', { nested: { b: 2, a: 1 }, list: [2, 1] });
    expect(repo.update).toHaveBeenCalledTimes(1);
    await store.setValue('k', { nested: { b: 3, a: 1 }, list: [2, 1] });
    expect(repo.update).toHaveBeenCalledTimes(2);
  });

  it('寫回與已確認值相同、但前一筆不同值仍在送出中:照常送出(不能讓舊的樂觀值留下)', async () => {
    const { repo } = fakeRepo([{ id: 'a', value: 1 }]);
    const store = createAppStateStore(repo);
    await store.load();
    await Promise.all([store.setValue('a', 2), store.setValue('a', 1)]);
    expect(repo.update).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().map.a).toBe(1);
  });

  it('同一新鍵快速寫兩次:只 create 一次,第二次走 update', async () => {
    const { repo } = fakeRepo();
    const store = createAppStateStore(repo);
    await store.load();
    await Promise.all([store.setValue('k', 1), store.setValue('k', 2)]);
    expect(repo.create).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith({ id: 'k', value: 2 });
  });

  it('函式型更新連續呼叫:以最新值累加,不會吃掉更新', async () => {
    const { repo } = fakeRepo([{ id: 'n', value: 0 }]);
    const store = createAppStateStore(repo);
    await store.load();
    const inc = (v: unknown) => (v as number) + 1;
    await Promise.all([store.updateValue('n', inc, 0), store.updateValue('n', inc, 0)]);
    expect(store.getSnapshot().map.n).toBe(2);
    expect(repo.update).toHaveBeenLastCalledWith({ id: 'n', value: 2 });
  });

  it('寫入失敗:還原為伺服器最後確認的值', async () => {
    const { repo } = fakeRepo([{ id: 'a', value: 1 }]);
    repo.update.mockRejectedValueOnce(new Error('500'));
    const onError = vi.fn();
    const store = createAppStateStore(repo, { onError });
    await store.load();
    expect(await store.setValue('a', 2)).toBe(false);
    expect(store.getSnapshot().map.a).toBe(1);
    expect(onError).toHaveBeenCalledOnce();
  });

  it('較舊的寫入失敗時,不覆蓋之後較新的值', async () => {
    const { repo } = fakeRepo([{ id: 'a', value: 1 }]);
    let rejectFirst!: (e: unknown) => void;
    repo.update.mockImplementationOnce(() => new Promise((_, rej) => { rejectFirst = rej; }));
    const store = createAppStateStore(repo, { onError: vi.fn() });
    await store.load();
    const p1 = store.setValue('a', 2);
    const p2 = store.setValue('a', 3);
    rejectFirst(new Error('500'));
    await Promise.all([p1, p2]);
    expect(store.getSnapshot().map.a).toBe(3);
  });

  it('ConflictError:呼叫 onConflict 並重新載入', async () => {
    const { repo } = fakeRepo([{ id: 'a', value: 1 }]);
    repo.update.mockRejectedValueOnce(new ConflictError());
    const onConflict = vi.fn();
    const store = createAppStateStore(repo, { onConflict });
    await store.load();
    await store.setValue('a', 2);
    expect(onConflict).toHaveBeenCalledOnce();
    expect(repo.getAll).toHaveBeenCalledTimes(2);
  });

  it('updateValue 遇到衝突:以最新雲端值重算後重送,不丟掉任一邊的修改', async () => {
    const { repo, rows } = fakeRepo([{ id: 'list', value: ['a'] }]);
    const store = createAppStateStore(repo, { onConflict: vi.fn() });
    await store.load();
    // 其他裝置在這之間新增了 b
    rows.set('list', { id: 'list', value: ['a', 'b'] });
    repo.update.mockRejectedValueOnce(new ConflictError());
    const ok = await store.updateValue('list', prev => [...(prev as string[]), 'c'], []);
    expect(ok).toBe(true);
    expect(store.getSnapshot().map.list).toEqual(['a', 'b', 'c']);
    expect(repo.update).toHaveBeenLastCalledWith({ id: 'list', value: ['a', 'b', 'c'] });
  });

  it('兩個鍵同時衝突(兩次重新載入重疊):重算時仍以最新雲端值為基礎', async () => {
    const { repo, rows } = fakeRepo([{ id: 'a', value: ['x'] }, { id: 'b', value: ['x'] }]);
    const store = createAppStateStore(repo, { onConflict: vi.fn() });
    await store.load();
    rows.set('a', { id: 'a', value: ['x', 'remote'] });
    rows.set('b', { id: 'b', value: ['x', 'remote'] });
    repo.update.mockRejectedValueOnce(new ConflictError()).mockRejectedValueOnce(new ConflictError());
    // 第二次重新載入延後完成:第一次載入的結果會因世代較舊而被丟棄
    let releaseSecond!: () => void;
    const realGetAll = repo.getAll.getMockImplementation()!;
    repo.getAll
      .mockImplementationOnce(realGetAll)
      .mockImplementationOnce(async () => { await new Promise<void>(r => { releaseSecond = r; }); return realGetAll(); });
    const add = (v: string) => (prev: unknown) => [...(prev as string[]), v];
    const done = Promise.all([store.updateValue('a', add('mine'), []), store.updateValue('b', add('mine'), [])]);
    await new Promise(r => setTimeout(r, 0));
    releaseSecond();
    await done;
    expect(rows.get('a')!.value).toEqual(['x', 'remote', 'mine']);
    expect(rows.get('b')!.value).toEqual(['x', 'remote', 'mine']);
  });

  it('重新載入時,其他鍵進行中的寫入不會被雲端舊值蓋掉', async () => {
    const { repo, rows } = fakeRepo([{ id: 'a', value: 1 }, { id: 'b', value: 1 }]);
    const store = createAppStateStore(repo, { onConflict: vi.fn() });
    await store.load();
    let releaseB!: () => void;
    repo.update.mockImplementation(async (e: StateEntry) => {
      if (e.id === 'a' && e.value === 2) throw new ConflictError();
      if (e.id === 'b') await new Promise<void>(r => { releaseB = r; });
      rows.set(e.id, e);
    });
    const pb = store.setValue('b', 5);              // 送出中
    await store.updateValue('a', () => 2, 0);       // 衝突 → 重新載入(雲端的 b 仍是 1)
    expect(store.getSnapshot().map.b).toBe(5);
    releaseB();
    await pb;
    expect(store.getSnapshot().map.b).toBe(5);
  });

  it('updateValue 重送後仍衝突:放棄並呼叫 onConflict', async () => {
    const { repo } = fakeRepo([{ id: 'n', value: 0 }]);
    repo.update.mockRejectedValue(new ConflictError());
    const onConflict = vi.fn();
    const store = createAppStateStore(repo, { onConflict });
    await store.load();
    expect(await store.updateValue('n', v => (v as number) + 1, 0)).toBe(false);
    expect(repo.update).toHaveBeenCalledTimes(2);
    expect(onConflict).toHaveBeenCalledOnce();
  });

  it('subscribe:狀態變更時通知,且 snapshot 參考會變', async () => {
    const { repo } = fakeRepo();
    const store = createAppStateStore(repo);
    const listener = vi.fn();
    store.subscribe(listener);
    const before = store.getSnapshot();
    await store.load();
    expect(listener).toHaveBeenCalled();
    expect(store.getSnapshot()).not.toBe(before);
  });
});
