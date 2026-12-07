import { NextResponse } from 'next/server';
import { parseSymbols } from '../../../../lib/symbolValidation';
import { guardMarketRequest } from '../../../../server/marketGuard';
import { getUpcomingDividendData } from '../../../../server/upcomingDividendSource';

/**
 * 下一次除息資料:{ announced, history }(見 server/upcomingDividendSource)。
 * 前端以 lib/upcomingDividends 推估每次配息的日期與金額。
 */
export async function GET(request: Request) {
  const limited = await guardMarketRequest(request);
  if (limited) return limited;

  const parsed = parseSymbols(new URL(request.url).searchParams.get('symbols') ?? '');
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    return NextResponse.json(await getUpcomingDividendData(parsed.symbols));
  } catch (error: unknown) {
    console.error('Error fetching upcoming dividends:', error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: 'Failed to fetch upcoming dividends' }, { status: 500 });
  }
}
