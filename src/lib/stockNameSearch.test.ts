import { describe, it, expect } from 'vitest';
import { searchNameMap, hasCjk } from './stockNameSearch';

const MAP = new Map([
  ['2330', '台積電'], ['2303', '聯電'], ['0050', '元大台灣50'], ['006208', '富邦台50'], ['2454', '聯發科'], ['3374', '精材'],
]);

describe('searchNameMap', () => {
  it('中文名稱搜尋', () => {
    expect(searchNameMap(MAP, '台積')).toEqual([{ code: '2330', name: '台積電' }]);
    expect(searchNameMap(MAP, '聯').map(h => h.code)).toEqual(['2303', '2454']);
  });
  it('代號開頭優先於名稱包含', () => {
    expect(searchNameMap(MAP, '23').map(h => h.code)).toEqual(['2303', '2330']);
  });
  it('名稱包含也找得到,空白回傳空陣列', () => {
    expect(searchNameMap(MAP, '台50').map(h => h.code)).toEqual(['006208']);
    expect(searchNameMap(MAP, '  ')).toEqual([]);
  });
  it('限制筆數', () => {
    expect(searchNameMap(MAP, '0', 1)).toHaveLength(1);
  });
  it('hasCjk', () => {
    expect(hasCjk('台積電')).toBe(true);
    expect(hasCjk('2330')).toBe(false);
  });
});
