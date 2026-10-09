import { createHmac, timingSafeEqual } from 'node:crypto';
import { adminUserIds, getAppEnv } from '@/lib/env';
import { HttpError } from '@/lib/http';

export const SESSION_COOKIE = 'halo_admin';
const SESSION_DAYS = 7;

export interface AdminSession {
  userId: string;
  name: string;
  exp: number;
}

function sign(payload: string): string {
  return createHmac('sha256', getAppEnv().SESSION_SECRET).update(payload).digest('base64url');
}

export function createSessionToken(session: Omit<AdminSession, 'exp'>): string {
  const full: AdminSession = { ...session, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 };
  const payload = Buffer.from(JSON.stringify(full)).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function parseSessionToken(token: string | undefined | null): AdminSession | null {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString()) as AdminSession;
    if (!session.userId || session.exp < Math.floor(Date.now() / 1000)) return null;
    if (!adminUserIds().includes(session.userId)) return null;
    return session;
  } catch {
    return null;
  }
}

export function sessionCookieHeader(token: string | null): string {
  const base = `${SESSION_COOKIE}=${token ?? ''}; Path=/; HttpOnly; SameSite=Lax; Secure`;
  return token ? `${base}; Max-Age=${SESSION_DAYS * 86400}` : `${base}; Max-Age=0`;
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return undefined;
}

/** 讀取並驗證後台 session；無效時丟 401 */
export function requireAdmin(req: Request): AdminSession {
  const session = parseSessionToken(readCookie(req, SESSION_COOKIE));
  if (!session) throw new HttpError(401, '請先登入');
  return session;
}

export function isAdminUser(userId: string): boolean {
  return adminUserIds().includes(userId);
}
