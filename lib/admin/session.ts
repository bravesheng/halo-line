import { createHmac, timingSafeEqual } from 'node:crypto';
import { CATALOG_EDIT_BY_STAFF } from '@/config/salon';
import { isAllowedAdmin, isOwner } from '@/lib/admin/staff';
import { getAppEnv } from '@/lib/env';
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

/** 讀取並驗證後台 session，並確認帳號仍在白名單（擁有者或資料庫人員）；無效時丟 401 */
export async function requireAdmin(req: Request): Promise<AdminSession> {
  const session = parseSessionToken(readCookie(req, SESSION_COOKIE));
  if (!session) throw new HttpError(401, '請先登入');
  if (!(await isAllowedAdmin(session.userId))) throw new HttpError(403, '此帳號的後台權限已移除');
  return session;
}

/** 只有擁有者（環境變數內的帳號）可以管理人員 */
export async function requireOwner(req: Request): Promise<AdminSession> {
  const session = await requireAdmin(req);
  if (!isOwner(session.userId)) throw new HttpError(403, '只有擁有者可以管理人員');
  return session;
}

/** 誰能修改服務項目與設計師：擁有者；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員都可以 */
export function canEditCatalog(userId: string): boolean {
  return CATALOG_EDIT_BY_STAFF || isOwner(userId);
}

export async function requireCatalogEditor(req: Request): Promise<AdminSession> {
  const session = await requireAdmin(req);
  if (!canEditCatalog(session.userId)) throw new HttpError(403, '只有擁有者可以修改服務項目與設計師');
  return session;
}
