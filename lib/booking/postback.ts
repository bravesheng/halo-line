import { z } from 'zod';

/**
 * postback data 上限 300 字；只放動作、預約編號、選項序號，不放個資。
 * pick=選替代時段、none=都不方便、cancel=請顧客確認取消、cancel_yes=確定取消、keep=保留預約
 */
const schema = z.object({
  v: z.literal('1'),
  a: z.enum(['pick', 'none', 'cancel', 'cancel_yes', 'keep']),
  b: z.coerce.number().int().positive(),
  p: z.coerce.number().int().positive().optional(),
});

export type PostbackAction = z.infer<typeof schema>['a'];

export interface PostbackData {
  a: PostbackAction;
  /** 預約編號 */
  b: number;
  /** 替代時段序號（pick 時使用） */
  p?: number;
}

export function encodePostback(d: PostbackData): string {
  const sp = new URLSearchParams({ v: '1', a: d.a, b: String(d.b) });
  if (d.p !== undefined) sp.set('p', String(d.p));
  const s = sp.toString();
  if (s.length > 300) throw new Error('postback data too long');
  return s;
}

export function decodePostback(data: string): PostbackData | null {
  const r = schema.safeParse(Object.fromEntries(new URLSearchParams(data)));
  if (!r.success) return null;
  const { a, b, p } = r.data;
  return p === undefined ? { a, b } : { a, b, p };
}
