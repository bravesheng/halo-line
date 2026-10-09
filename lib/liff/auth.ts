import { HttpError } from '@/lib/http';
import { verifyLiffIdToken, type LiffIdentity } from '@/lib/line/id-token';

/** 從 Authorization: Bearer <LIFF ID Token> 取得並驗證顧客身分 */
export async function requireLiffUser(req: Request): Promise<LiffIdentity> {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new HttpError(401, '缺少 ID token');
  return verifyLiffIdToken(token);
}
