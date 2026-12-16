import { NextResponse } from 'next/server';
import { getChineseName, searchStockNames } from '../../../lib/twse-names';
import { MAX_QUERY_LENGTH } from '../../../lib/stockNameSearch';
import { guardMarketRequest } from '../../../server/marketGuard';

export async function GET(request: Request) {
  const limited = await guardMarketRequest(request);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);

  // ?q=台積:代號或中文名稱搜尋,回傳最多 8 筆 { code, name }
  const q = searchParams.get('q')?.trim();
  if (q !== undefined) {
    if (!q || q.length > MAX_QUERY_LENGTH || /[<>]/.test(q) || [...q].some(c => c.charCodeAt(0) < 32)) {
      return NextResponse.json({ error: 'Invalid query' }, { status: 400 });
    }
    try {
      return NextResponse.json({ results: await searchStockNames(q) });
    } catch (err) {
      console.error('Error searching TWSE names:', err instanceof Error ? err.message : String(err));
      return NextResponse.json({ error: 'Failed to search' }, { status: 500 });
    }
  }

  const code = searchParams.get('code')?.trim();

  if (!code) return NextResponse.json({ error: 'Missing code' }, { status: 400 });
  if (!/^[A-Za-z0-9]{1,10}$/.test(code)) return NextResponse.json({ error: 'Invalid code' }, { status: 400 });

  try {
    const name = await getChineseName(code);
    return NextResponse.json({ name });
  } catch (err) {
    console.error('Error fetching TWSE name:', err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: 'Failed to fetch name' }, { status: 500 });
  }
}
