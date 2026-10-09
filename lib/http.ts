import { unstable_rethrow } from 'next/navigation';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function jsonError(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}

/** 把 handler 內丟出的 HttpError 轉成 JSON 回應，其他錯誤回 500 並記錄；Next 內部的控制流錯誤原樣拋出 */
export async function withErrorHandling(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof HttpError) return jsonError(e.status, e.message);
    console.error(e);
    return jsonError(500, 'internal error');
  }
}
