import { NextResponse } from 'next/server';
import { getChineseName } from '../../../lib/twse-names';
import { guardMarketRequest } from '../../../server/marketGuard';

export async function GET(request: Request) {
  const limited = await guardMarketRequest(request);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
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
