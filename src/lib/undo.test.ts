import { describe, it, expect } from 'vitest';
import { insertAt, removeById, restoreInto } from './undo';

const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('undo helpers', () => {
  it('removeById 回傳被刪項目與原位置', () => {
    const r = removeById(list, 'b');
    expect(r.next.map(i => i.id)).toEqual(['a', 'c']);
    expect(r.removed).toEqual({ id: 'b' });
    expect(r.index).toBe(1);
  });

  it('removeById 找不到時不變', () => {
    const r = removeById(list, 'x');
    expect(r.removed).toBeNull();
    expect(r.next).toEqual(list);
  });

  it('restoreInto 放回原位置', () => {
    const { next, removed, index } = removeById(list, 'b');
    expect(restoreInto(next, removed!, index).map(i => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('restoreInto 重複復原不會產生兩筆', () => {
    expect(restoreInto(list, { id: 'b' }, 0)).toEqual(list);
  });

  it('insertAt 超出範圍夾到尾端', () => {
    expect(insertAt([1, 2], 3, 99)).toEqual([1, 2, 3]);
    expect(insertAt([1, 2], 0, -5)).toEqual([0, 1, 2]);
  });
});
