'use client';

import { useCallback, useEffect, useState } from 'react';
import { STATUS_LABEL, confirmedText, requestRows, type BookingLike } from '@/components/admin/format';
import { Field, Notice, PrimaryButton, SecondaryButton, inputClass } from '@/components/liff/ui';
import { DESIGNERS } from '@/config/salon';
import { formatDateZh } from '@/lib/booking/dates';
import { ALL_SLOTS } from '@/lib/booking/slots';

interface Detail extends BookingLike {
  events: Array<{ id: number; actor: string; action: string; createdAt: string; payload: unknown }>;
  customer: { displayName: string | null; isFollowing: boolean };
  customerHistoryCount: number;
}

const ACTION_LABEL: Record<string, string> = {
  submitted: '顧客送出申請',
  confirmed: '店家確認',
  declined: '店家婉拒',
  cancelled: '取消',
  proposal_expired: '替代時段逾期',
  proposed: '店家提出替代時段',
};

export function BookingDetail({ id }: { id: number }) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'view' | 'confirm' | 'decline' | 'cancel'>('view');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [form, setForm] = useState({ date: '', startTime: '', designer: '', note: '', reason: '' });

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/bookings/${id}`);
    if (!r.ok) {
      setError((await r.json().catch(() => ({}))).error ?? `讀取失敗 (${r.status})`);
      return;
    }
    const d = (await r.json()) as Detail;
    setData(d);
    setForm((f) => ({
      ...f,
      date: f.date || d.preferredDates[0] || '',
      startTime: f.startTime || d.preferredSlots[0] || ALL_SLOTS[0],
      designer: f.designer || d.designer || DESIGNERS[0].code,
    }));
  }, [id]);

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

  async function act(path: string, body: unknown, done: string) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`/api/admin/bookings/${id}/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `操作失敗 (${r.status})`);
      setToast(done);
      setMode('view');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-gray-500">載入中…</p>;

  const st = STATUS_LABEL[data.status] ?? { label: data.status, cls: 'bg-gray-100' };
  const canAct = ['submitted', 'proposed', 'customer_rejected', 'expired'].includes(data.status);
  const canCancel = canAct || data.status === 'confirmed';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">預約 #{data.id}</h1>
        <span className={`rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
      </div>
      {toast && <Notice kind="success">{toast}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!data.customer.isFollowing && <Notice kind="error">顧客已封鎖官方帳號，LINE 通知會送不到，請電話聯繫。</Notice>}

      {data.status === 'confirmed' && (
        <Notice kind="success">
          已確認：{confirmedText(data)}
          {data.storeNote ? `｜備註：${data.storeNote}` : ''}
        </Notice>
      )}
      {(data.status === 'declined' || data.status === 'cancelled') && data.declineReason && (
        <Notice kind="info">原因：{data.declineReason}</Notice>
      )}

      <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
        {requestRows(data).map(([k, v]) => (
          <div key={k} className="flex gap-3 px-3 py-2">
            <dt className="w-20 shrink-0 text-gray-500">{k}</dt>
            <dd className="flex-1 break-all">
              {k === '電話' ? (
                <a className="text-blue-700 underline" href={`tel:${v.replace(/[^0-9+]/g, '')}`}>
                  {v}
                </a>
              ) : (
                v
              )}
            </dd>
          </div>
        ))}
        <div className="flex gap-3 px-3 py-2">
          <dt className="w-20 shrink-0 text-gray-500">歷史</dt>
          <dd>此顧客另有 {data.customerHistoryCount} 筆預約</dd>
        </div>
      </dl>

      {mode === 'view' && (
        <div className="grid grid-cols-2 gap-3">
          {canAct && <PrimaryButton onClick={() => setMode('confirm')}>確認預約</PrimaryButton>}
          {canAct && <SecondaryButton onClick={() => setMode('decline')}>婉拒</SecondaryButton>}
          {canCancel && !canAct && <SecondaryButton onClick={() => setMode('cancel')}>取消預約</SecondaryButton>}
        </div>
      )}

      {mode === 'confirm' && (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <h2 className="font-semibold">確認預約時間</h2>
          <Field label="日期">
            <select className={inputClass} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}>
              {data.preferredDates.map((d) => (
                <option key={d} value={d}>
                  {formatDateZh(d, { withYear: true })}（顧客希望）
                </option>
              ))}
              {!data.preferredDates.includes(form.date) && form.date && <option value={form.date}>{form.date}</option>}
            </select>
          </Field>
          <Field label="其他日期（選填，覆蓋上面）">
            <input type="date" className={inputClass} onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="開始時間">
            <select className={inputClass} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })}>
              {ALL_SLOTS.map((t) => (
                <option key={t} value={t}>
                  {t}
                  {data.preferredSlots.includes(t) ? '（顧客希望）' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="設計師">
            <select className={inputClass} value={form.designer} onChange={(e) => setForm({ ...form, designer: e.target.value })}>
              {DESIGNERS.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="店內備註（顧客看不到）">
            <input className={inputClass} value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <SecondaryButton onClick={() => setMode('view')}>返回</SecondaryButton>
            <PrimaryButton
              disabled={busy || !form.date}
              onClick={() => act('confirm', { date: form.date, startTime: form.startTime, designer: form.designer, note: form.note || undefined }, '已確認，並已通知顧客')}
            >
              {busy ? '處理中…' : '確認並通知顧客'}
            </PrimaryButton>
          </div>
        </div>
      )}

      {(mode === 'decline' || mode === 'cancel') && (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <h2 className="font-semibold">{mode === 'decline' ? '婉拒這筆預約' : '取消這筆預約'}</h2>
          <Field label={mode === 'decline' ? '原因（會顯示給顧客）' : '原因（選填，會顯示給顧客）'}>
            <input className={inputClass} value={form.reason} maxLength={200} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <SecondaryButton onClick={() => setMode('view')}>返回</SecondaryButton>
            <PrimaryButton
              disabled={busy || (mode === 'decline' && !form.reason.trim())}
              onClick={() =>
                mode === 'decline'
                  ? act('decline', { reason: form.reason }, '已婉拒，並已通知顧客')
                  : act('cancel', { reason: form.reason }, '已取消，並已通知顧客')
              }
            >
              {busy ? '處理中…' : '送出並通知顧客'}
            </PrimaryButton>
          </div>
        </div>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-700">紀錄</h2>
        <ul className="space-y-1 text-xs text-gray-600">
          {data.events.map((e) => (
            <li key={e.id}>
              {new Date(e.createdAt).toLocaleString('zh-TW', { hour12: false })}｜{ACTION_LABEL[e.action] ?? e.action}
              {e.actor === 'store' ? '（店家）' : e.actor === 'system' ? '（系統）' : ''}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
