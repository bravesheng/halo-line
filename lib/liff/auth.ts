import { HttpError } from '@/lib/http';
import { verifyLiffIdToken, type LiffIdentity } from '@/lib/line/id-token';

/**
 * 從 Authorization: Bearer <LIFF ID Token> 取得並驗證顧客身分。
 * 本機開發可設 DEV_LIFF_USER_ID，並以 token "dev" 略過 LINE 驗證（正式環境永遠不生效）。
 */
export async function requireLiffUser(req: Request): Promise<LiffIdentity> {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new HttpError(401, '缺少 ID token');
  if (process.env.NODE_ENV !== 'production' && process.env.DEV_LIFF_USER_ID && token === 'dev') {
    return { userId: process.env.DEV_LIFF_USER_ID, name: 'Dev User' };
  }
  return verifyLiffIdToken(token);
}
