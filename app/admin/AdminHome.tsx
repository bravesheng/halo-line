'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCatalog } from '@/components/admin/AdminShell';
import { STATUS_LABEL, confirmedText, relativeTime, type BookingLike } from '@/components/admin/format';
import { detectPushSupport, getExistingSubscription } from '@/components/admin/push-client';
import { formatDateListZh } from '@/lib/booking/dates';
import { serviceDurationText, serviceLabels } from '@/lib/booking/format';

const VIEWS = [
  { key: 'pending', label: '待處理' },
  { key: 'waiting', label: '等顧客' },
  { key: 'upcoming', label: '近期預約' },
  { key: 'recent', label: '全部' },
] as const;
type View = (typeof VIEWS)[number]['key'];

export function AdminHome() {
  const catalog = useCatalog();
  const [view, setView] = useState<View>('pending');
  const [bookings, setBookings] = useState<BookingLike[] | null>(null);
  const [error, setError] = useState('');
  const [quota, setQuota] = useState<{ limit: number | null; used: number; warnAt: number } | null>(null);
  const [pushHint, setPushHint] = useState<'none' | 'enable' | 'install'>('none');

  useEffect(() => {
    fetch(`/api/admin/bookings?view=${view}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `讀取失敗 (${r.status})`);
        return (await r.json()) as { bookings: BookingLike[] };
      })
      .then((d) => setBookings(d.bookings))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [view]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const support = detectPushSupport();
      if (support.ok) {
        const sub = await getExistingSubscription().catch(() => null);
        if (!cancelled && !sub) setPushHint('enable');
      } else if (support.reason === 'ios_not_standalone' || support.reason === 'in_line') {
        if (!cancelled) setPushHint('install');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    fetch('/api/admin/quota')
      .then((r) => (r.ok ? r.json() : null))
      .then((q) => setQuota(q))
      .catch(() => undefined);
  }, []);

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Link href="/admin/bookings/new" className="rounded-lg bg-rose-700 px-3 py-1.5 text-sm font-medium text-white">
          ＋ 新增預約
        </Link>
      </div>
      <nav className="mb-4 flex gap-2 overflow-x-auto">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => {
              setBookings(null);
              setError('');
              setView(v.key);
            }}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${view === v.key ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700'}`}
          >
            {v.label}
          </button>
        ))}
      </nav>
      {pushHint !== 'none' && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {pushHint === 'enable' ? '這台裝置還沒開啟通知，' : '要在手機上收到新預約通知，'}
          <Link href="/admin/notify" className="underline">
            到「通知」頁設定
          </Link>
          。
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {bookings === null && !error && <p className="text-sm text-gray-700">載入中…</p>}
      {bookings && bookings.length === 0 && <p className="text-sm text-gray-700">目前沒有資料</p>}
      <ul className="space-y-2">
        {bookings?.map((b) => {
          const st = STATUS_LABEL[b.status] ?? { label: b.status, cls: 'bg-gray-100' };
          const duration = serviceDurationText(b.services, catalog);
          return (
            <li key={b.id}>
              <Link href={`/admin/bookings/${b.id}`} className="block rounded-xl border border-gray-200 bg-white p-3 active:bg-gray-50">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-900">
                    #{b.id} {b.customerName}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
                </div>
                <div className="mt-1 text-sm text-gray-700">
                  {serviceLabels(b.services, catalog)}
                  {duration ? `（${duration}）` : ''}
                </div>
                <div className="mt-1 text-xs text-gray-700">
                  {b.status === 'confirmed' ? confirmedText(b, catalog) : formatDateListZh(b.preferredDates)} · {relativeTime(b.createdAt)}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {quota && (
        <p className="mt-6 text-xs text-gray-700">
          本月 Push 用量 {quota.used}
          {quota.limit !== null ? ` / ${quota.limit}` : ''} 則
          {quota.used >= quota.warnAt && <span className="ml-1 text-red-600">已接近免費額度上限</span>}
        </p>
      )}
    </div>
  );
}
