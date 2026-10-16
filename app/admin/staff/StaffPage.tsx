'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdminUser } from '@/components/admin/AdminShell';
import { relativeTime } from '@/components/admin/format';
import { Field, Notice, PrimaryButton, inputClass } from '@/components/liff/ui';

interface Staff {
  id: number | null;
  lineUserId: string;
  name: string;
  source: 'env' | 'db';
  notifyNewBooking: boolean;
  isActive: boolean;
}
interface Customer {
  lineUserId: string;
  displayName: string;
  pictureUrl: string;
  updatedAt: string;
  isFollowing: boolean;
  isAdmin: boolean;
}

const shortId = (id: string) => `${id.slice(0, 5)}…${id.slice(-4)}`;

export function StaffPage() {
  const me = useAdminUser();
  const [data, setData] = useState<{ admins: Staff[]; recentCustomers: Customer[] } | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [manual, setManual] = useState({ lineUserId: '', name: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/staff');
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `讀取失敗 (${r.status})`);
    setData(await r.json());
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function call(method: string, path: string, body?: unknown, done = '已更新') {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(path, {
        method,
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `操作失敗 (${r.status})`);
      setToast(done);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const isOwner = data?.admins.some((a) => a.source === 'env' && a.lineUserId === me?.userId) ?? false;

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-gray-700">載入中…</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-gray-900">後台人員</h1>
      {toast && <Notice kind="success">{toast}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!isOwner && <Notice kind="info">只有擁有者可以新增或修改人員。</Notice>}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-700">目前可登入的帳號</h2>
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
          {data.admins.map((a) => (
            <li key={a.lineUserId} className="flex items-center justify-between gap-3 px-3 py-2">
              <div>
                <div className="font-medium">
                  {a.name}{' '}
                  <span className="text-xs text-gray-700">{a.source === 'env' ? '擁有者' : a.isActive ? '店員' : '已停用'}</span>
                </div>
                <div className="text-xs text-gray-700">{shortId(a.lineUserId)}</div>
              </div>
              {a.source === 'db' && isOwner ? (
                <div className="flex shrink-0 items-center gap-2 text-xs">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={a.notifyNewBooking}
                      disabled={busy}
                      onChange={(e) => call('PATCH', `/api/admin/staff/${a.id}`, { notifyNewBooking: e.target.checked })}
                    />
                    收通知
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-lg border border-gray-300 px-2 py-1"
                    onClick={() => call('DELETE', `/api/admin/staff/${a.id}`, undefined, '已移除')}
                  >
                    移除
                  </button>
                </div>
              ) : (
                <span className="text-xs text-gray-700">{a.notifyNewBooking ? '收通知' : '不收通知'}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {isOwner && (
        <section>
          <h2 className="mb-1 text-sm font-semibold text-gray-700">最近與官方帳號互動的帳號</h2>
          <p className="mb-2 text-xs text-gray-700">請對方先把官方帳號加為好友，或傳一則訊息（貼圖也可以）給官方帳號，就會出現在這裡。</p>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
            {data.recentCustomers.length === 0 && <li className="px-3 py-2 text-gray-700">還沒有資料</li>}
            {data.recentCustomers.map((c) => (
              <li key={c.lineUserId} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="flex items-center gap-2">
                  {c.pictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.pictureUrl} alt="" className="h-8 w-8 rounded-full" />
                  ) : (
                    <span className="h-8 w-8 rounded-full bg-gray-200" />
                  )}
                  <div>
                    <div className="font-medium">{c.displayName || '（無名稱）'}</div>
                    <div className="text-xs text-gray-700">
                      {shortId(c.lineUserId)} · {relativeTime(c.updatedAt)}
                      {!c.isFollowing && ' · 已封鎖'}
                    </div>
                  </div>
                </div>
                {c.isAdmin ? (
                  <span className="text-xs text-gray-700">已是人員</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    className="shrink-0 rounded-lg bg-gray-900 px-3 py-1 text-xs text-white"
                    onClick={() =>
                      call('POST', '/api/admin/staff', { lineUserId: c.lineUserId, name: c.displayName, notifyNewBooking: true }, `已加入 ${c.displayName}`)
                    }
                  >
                    加入
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isOwner && (
        <section className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <h2 className="text-sm font-semibold text-gray-700">手動輸入 userId 加入</h2>
          <Field label="LINE userId（U 開頭 33 字）">
            <input className={inputClass} value={manual.lineUserId} onChange={(e) => setManual({ ...manual, lineUserId: e.target.value })} />
          </Field>
          <Field label="名稱">
            <input className={inputClass} value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} />
          </Field>
          <PrimaryButton
            disabled={busy || !/^U[0-9a-f]{32}$/.test(manual.lineUserId.trim())}
            onClick={() =>
              call('POST', '/api/admin/staff', { lineUserId: manual.lineUserId.trim(), name: manual.name, notifyNewBooking: true }, '已加入').then(() =>
                setManual({ lineUserId: '', name: '' }),
              )
            }
          >
            加入人員
          </PrimaryButton>
        </section>
      )}
    </div>
  );
}
