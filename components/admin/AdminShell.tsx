'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface AdminUser {
  userId: string;
  name: string;
}
type AuthState =
  | { status: 'loading'; detail: string }
  | { status: 'denied'; message: string }
  | { status: 'ready'; user: AdminUser };

const AdminContext = createContext<AdminUser | null>(null);
export const useAdminUser = () => useContext(AdminContext);

/** 後台外框：先用 session cookie，沒有就走後台 LIFF（LINE Login）換 session */
export function AdminShell({ liffId, children }: { liffId: string; children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading', detail: '檢查登入狀態…' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // 從 LIFF 深連結（https://liff.line.me/<id>/bookings/1001）進來時，網址會帶 liff.state，
        // 必須先跑 liff.init() 讓它導向正確的子路徑，不能因為已有 session 就略過
        const hasLiffState = new URLSearchParams(window.location.search).has('liff.state');
        let liffReady: typeof import('@line/liff').default | null = null;
        if (liffId && (hasLiffState || window.location.hostname.endsWith('liff.line.me'))) {
          const { default: liff } = await import('@line/liff');
          await liff.init({ liffId, withLoginOnExternalBrowser: true });
          liffReady = liff;
          if (hasLiffState) return; // liff.init 會以 liff.state 重新導向，等新頁面再處理登入
        }
        const me = await fetch('/api/admin/auth/me');
        if (me.ok) {
          const user = (await me.json()) as AdminUser;
          if (!cancelled) setAuth({ status: 'ready', user });
          return;
        }
        setAuth({ status: 'loading', detail: '透過 LINE 登入…' });
        if (!liffId) throw new Error('缺少 NEXT_PUBLIC_LIFF_ID_ADMIN');
        const liff = liffReady ?? (await import('@line/liff')).default;
        if (!liffReady) await liff.init({ liffId, withLoginOnExternalBrowser: true });
        if (!liff.isLoggedIn()) {
          liff.login({ redirectUri: window.location.href });
          return;
        }
        const idToken = liff.getIDToken();
        if (!idToken) throw new Error('取不到 ID token，請確認後台 LIFF 的 scopes 有勾選 openid');
        const res = await fetch('/api/admin/auth/line', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        const data = (await res.json()) as AdminUser & { error?: string };
        if (!res.ok) throw new Error(data.error ? `${data.error}（userId: ${data.userId ?? '?'}）` : `登入失敗 (${res.status})`);
        if (!cancelled) setAuth({ status: 'ready', user: data });
      } catch (e) {
        if (!cancelled) setAuth({ status: 'denied', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liffId]);

  if (auth.status === 'loading') return <main className="p-6 text-center text-gray-500">{auth.detail}</main>;
  if (auth.status === 'denied') {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-lg font-bold">無法進入後台</h1>
        <p className="mt-2 text-sm text-red-600">{auth.message}</p>
      </main>
    );
  }

  return (
    <AdminContext.Provider value={auth.user}>
      <div className="mx-auto min-h-screen max-w-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
          <Link href="/admin" className="font-bold">
            哈囉沙龍 後台
          </Link>
          <nav className="flex items-center gap-3 text-xs text-gray-500">
            <Link href="/admin/notify" className="underline">
              通知
            </Link>
            <Link href="/admin/staff" className="underline">
              人員
            </Link>
            <span>{auth.user.name}</span>
          </nav>
        </header>
        <div className="p-4">{children}</div>
      </div>
    </AdminContext.Provider>
  );
}
