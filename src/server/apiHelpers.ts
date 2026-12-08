import { ZodError } from 'zod';
import { auth } from '../auth';
import { reportError } from '../lib/errorReporting';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message ?? code);
  }
}

export async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new ApiError(401, 'unauthorized', '請先登入');
  return id;
}

/** 單一請求本文上限。Vercel 本身上限約 4.5MB,這裡再收緊,避免單一帳號灌入大量資料。 */
export const MAX_BODY_BYTES = 4 * 1024 * 1024;

/** 讀取並解析 JSON 本文;超過大小上限回 413,格式錯誤回 422。 */
export async function readJsonBody(req: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ApiError(413, 'payload_too_large', '資料量過大');
  }
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new ApiError(413, 'payload_too_large', '資料量過大');
  }
  return JSON.parse(text);
}

export async function handleApi(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) {
      return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    }
    if (e instanceof ZodError) {
      return Response.json(
        { error: { code: 'validation_failed', message: e.issues.map(i => i.message).join('; ') } },
        { status: 422 },
      );
    }
    if (e instanceof SyntaxError) {
      return Response.json(
        { error: { code: 'validation_failed', message: '請求格式錯誤' } },
        { status: 422 },
      );
    }
    // 只記錄錯誤類型與訊息,不輸出整個物件,避免把使用者財務資料寫進伺服器日誌
    console.error('[api] unhandled error:', e instanceof Error ? `${e.name}: ${e.message}` : 'unknown');
    reportError(e, { area: 'api' });
    return Response.json({ error: { code: 'internal_error', message: '伺服器錯誤' } }, { status: 500 });
  }
}
