import { getLoginEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';

export interface LiffIdentity {
  userId: string;
  name?: string;
  picture?: string;
}

/**
 * 向 LINE 驗證 LIFF 的 ID Token，取得 userId（sub）。
 * 同一個 Provider 底下的 LINE Login 與 Messaging API channel 共用 userId。
 */
export async function verifyLiffIdToken(idToken: string): Promise<LiffIdentity> {
  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: idToken, client_id: getLoginEnv().LINE_LOGIN_CHANNEL_ID }),
    cache: 'no-store',
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new HttpError(401, `ID token 驗證失敗 (${res.status}) ${detail.slice(0, 200)}`);
  }
  const json = (await res.json()) as { sub?: string; name?: string; picture?: string };
  if (!json.sub) throw new HttpError(401, 'ID token 缺少 sub');
  return { userId: json.sub, name: json.name, picture: json.picture };
}
