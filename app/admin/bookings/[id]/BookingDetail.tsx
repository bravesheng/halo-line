'use client';

import { useCallback, useEffect, useState } from 'react';
import { useCatalog } from '@/components/admin/AdminShell';
import { STATUS_LABEL, confirmedText, requestRows, type BookingLike } from '@/components/admin/format';
import { Field, Notice, PrimaryButton, SecondaryButton, inputClass } from '@/components/liff/ui';
import { PROPOSAL_EXPIRES_MAX_MINUTES, PROPOSAL_EXPIRES_MINUTES, PROPOSAL_EXPIRES_MIN_MINUTES } from '@/config/salon';
import { formatDateZh } from '@/lib/booking/dates';
import { designerLabel, parsePreferredOptions } from '@/lib/booking/format';
import { ALL_SLOTS } from '@/lib/booking/slots';
import { activeItems, type CatalogItem } from '@/lib/catalog';

interface Proposal {
  id: number;
  seq: number;
  date: string;
  startTime: string;
  designer: string | null;
  status: 'open' | 'chosen' | 'void';
}

interface Detail extends BookingLike {
  proposalExpiresAt: string | null;
  proposals: Proposal[];
  events: Array<{ id: number; actor: string; action: string; createdAt: string; payload: unknown }>;
  customer: { displayName: string | null; isFollowing: boolean };
  customerHistoryCount: number;
}

const ACTION_LABEL: Record<string, string> = {
  submitted: '顧客送出申請',
  store_created: '店家代客建立（直接確認）',
  confirmed: '店家確認',
  declined: '店家婉拒',
  cancelled: '取消',
  proposal_expired: '替代時段逾期',
  proposed: '店家提出替代時段',
  customer_picked: '顧客選擇替代時段',
  customer_rejected: '顧客表示都不方便',
  customer_cancelled: '顧客取消',
};

type OptionRow = { date: string; startTime: string; designer: string };

/** 下拉選單：可選的設計師，加上目前值若已停用仍能顯示 */
function DesignerOptions({ designers, current, all }: { designers: CatalogItem[]; current: string; all: CatalogItem[] }) {
  const stale = current && !designers.some((d) => d.code === current) ? all.find((d) => d.code === current) : null;
  return (
    <>
      {stale && <option value={stale.code}>{stale.label}（已停用，請改選）</option>}
      {designers.map((d) => (
        <option key={d.code} value={d.code}>
          {d.label}
        </option>
      ))}
    </>
  );
}

export function BookingDetail({ id }: { id: number }) {
  const catalog = useCatalog();
  const designers = activeItems(catalog.designers);
  const firstDesigner = designers[0]?.code ?? '';
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'view' | 'confirm' | 'propose' | 'decline' | 'cancel'>('view');
  const [options, setOptions] = useState<OptionRow[]>([]);
  // 回覆期限輸入框保留原始文字，使用者才能清空重打；送出時才轉成分鐘數
  const [expiresInput, setExpiresInput] = useState(String(PROPOSAL_EXPIRES_MINUTES));
  const expiresParsed = /^\d+$/.test(expiresInput.trim()) ? Number(expiresInput.trim()) : NaN;
  const expiresValid = expiresParsed >= PROPOSAL_EXPIRES_MIN_MINUTES && expiresParsed <= PROPOSAL_EXPIRES_MAX_MINUTES;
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
    const parsedOpts = parsePreferredOptions(d.preferredOptions);
    const firstDate = parsedOpts?.[0]?.date || d.preferredDates[0] || '';
    const firstSlot = parsedOpts?.[0]?.slots[0] || d.preferredSlots[0] || ALL_SLOTS[0];
    setForm((f) => ({
      ...f,
      date: f.date || firstDate,
      startTime: f.startTime || firstSlot,
      designer: f.designer || d.designer || firstDesigner,
    }));
    setOptions((o) => (o.length ? o : [{ date: firstDate, startTime: firstSlot, designer: d.designer || firstDesigner }]));
  }, [id, firstDesigner]);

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
  if (!data) return <p className="text-sm text-gray-700">載入中…</p>;

  const st = STATUS_LABEL[data.status] ?? { label: data.status, cls: 'bg-gray-100' };
  const canAct = ['submitted', 'proposed', 'customer_rejected', 'expired'].includes(data.status);
  const canCancel = canAct || data.status === 'confirmed';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">預約 #{data.id}</h1>
        <span className={`rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
      </div>
      {toast && <Notice kind="success">{toast}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!data.customer.isFollowing && <Notice kind="error">顧客已封鎖官方帳號，LINE 通知會送不到，請電話聯繫。</Notice>}
      {data.events.some((e) => e.action === 'store_created') && <Notice kind="info">這筆預約由店家在後台代客建立。</Notice>}

      {data.status === 'confirmed' && (
        <Notice kind="success">
          已確認：{confirmedText(data, catalog)}
          {data.storeNote ? `｜備註：${data.storeNote}` : ''}
        </Notice>
      )}
      {(data.status === 'declined' || data.status === 'cancelled') && data.declineReason && (
        <Notice kind="info">原因：{data.declineReason}</Notice>
      )}

      <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
        {requestRows(data, catalog).map(([k, v]) => (
          <div key={k} className="flex gap-3 px-3 py-2">
            <dt className="w-20 shrink-0 text-gray-700">{k}</dt>
            <dd className="flex-1 break-all">
              {k === '聯絡電話' ? (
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
          <dt className="w-20 shrink-0 text-gray-700">歷史</dt>
          <dd>此顧客另有 {data.customerHistoryCount} 筆預約</dd>
        </div>
      </dl>

      {data.status === 'proposed' && (
        <Notice kind="info">
          已提供替代時段，等顧客回覆
          {data.proposalExpiresAt ? `（期限 ${new Date(data.proposalExpiresAt).toLocaleString('zh-TW', { hour12: false })}）` : ''}：
          <ul className="mt-1 list-disc pl-5">
            {data.proposals.filter((p) => p.status !== 'void').map((p) => (
              <li key={p.id}>
                {formatDateZh(p.date)} {p.startTime} {designerLabel(p.designer, catalog)}
                {p.status === 'chosen' ? '（顧客已選）' : ''}
              </li>
            ))}
          </ul>
        </Notice>
      )}

      {mode === 'view' && (
        <div className="grid grid-cols-2 gap-3">
          {canAct && <PrimaryButton onClick={() => setMode('confirm')}>確認預約</PrimaryButton>}
          {canAct && <SecondaryButton onClick={() => setMode('propose')}>{data.status === 'proposed' ? '重新提出時段' : '提出替代時段'}</SecondaryButton>}
          {canAct && <SecondaryButton onClick={() => setMode('decline')}>婉拒</SecondaryButton>}
          {canCancel && <SecondaryButton onClick={() => setMode('cancel')}>取消預約</SecondaryButton>}
        </div>
      )}

      {mode === 'propose' && (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <h2 className="font-semibold text-gray-900">提出替代時段（最多三組）</h2>
          <p className="text-xs text-gray-700">顧客會收到一張卡片，點選其中一組即自動確認；這些時段請先在店內保留。</p>
          {options.map((o, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-gray-200 bg-white p-2">
              <div className="flex items-center justify-between text-sm font-medium">
                <span>第 {i + 1} 組</span>
                {options.length > 1 && (
                  <button type="button" className="text-xs text-red-600" onClick={() => setOptions(options.filter((_, j) => j !== i))}>
                    移除
                  </button>
                )}
              </div>
              <Field label="日期">
                <input
                  type="date"
                  className={inputClass}
                  value={o.date}
                  onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))}
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="預約時間">
                  <select className={inputClass} value={o.startTime} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, startTime: e.target.value } : x)))}>
                    {ALL_SLOTS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="設計師">
                  <select className={inputClass} value={o.designer} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, designer: e.target.value } : x)))}>
                    <DesignerOptions designers={designers} current={o.designer} all={catalog.designers} />
                  </select>
                </Field>
              </div>
            </div>
          ))}
          {options.length < 3 && (
            <SecondaryButton onClick={() => setOptions([...options, { ...options[options.length - 1] }])}>＋ 再加一組</SecondaryButton>
          )}
          <Field label="顧客回覆期限（分鐘）" hint={`預設 ${PROPOSAL_EXPIRES_MINUTES} 分鐘；逾期後這筆會回到「待處理」`}>
            <input
              type="number"
              inputMode="numeric"
              min={PROPOSAL_EXPIRES_MIN_MINUTES}
              max={PROPOSAL_EXPIRES_MAX_MINUTES}
              step={1}
              className={inputClass}
              value={expiresInput}
              onChange={(e) => setExpiresInput(e.target.value)}
              onBlur={() => {
                // 離開欄位時只把超出範圍的數字夾回範圍；空白不自動補值，讓使用者自己填
                if (Number.isNaN(expiresParsed)) return;
                const clamped = Math.max(PROPOSAL_EXPIRES_MIN_MINUTES, Math.min(PROPOSAL_EXPIRES_MAX_MINUTES, expiresParsed));
                if (clamped !== expiresParsed) setExpiresInput(String(clamped));
              }}
            />
          </Field>
          {!expiresValid && (
            <p className="text-xs text-red-600">
              請輸入 {PROPOSAL_EXPIRES_MIN_MINUTES}～{PROPOSAL_EXPIRES_MAX_MINUTES} 之間的整數分鐘
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <SecondaryButton onClick={() => setMode('view')}>返回</SecondaryButton>
            <PrimaryButton
              disabled={busy || options.some((o) => !o.date) || !expiresValid}
              onClick={() => act('propose', { options, expiresInMinutes: expiresParsed }, '已送出替代時段，等顧客回覆')}
            >
              {busy ? '處理中…' : '送出並通知顧客'}
            </PrimaryButton>
          </div>
        </div>
      )}

      {mode === 'confirm' && (() => {
        const parsedOpts = parsePreferredOptions(data.preferredOptions);
        const preferredDates = parsedOpts ? parsedOpts.map((o) => o.date) : data.preferredDates;
        const preferredSlotsForDate = parsedOpts
          ? (parsedOpts.find((o) => o.date === form.date)?.slots ?? [])
          : data.preferredSlots;
        const onDateChange = (nextDate: string) => {
          const matched = parsedOpts?.find((o) => o.date === nextDate);
          const nextTime =
            matched && matched.slots.length > 0 && !matched.slots.includes(form.startTime)
              ? matched.slots[0]
              : form.startTime;
          setForm({ ...form, date: nextDate, startTime: nextTime });
        };
        return (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <h2 className="font-semibold text-gray-900">確認預約時間</h2>
          <Field label="日期">
            <select className={inputClass} value={form.date} onChange={(e) => onDateChange(e.target.value)}>
              {preferredDates.map((d) => (
                <option key={d} value={d}>
                  {formatDateZh(d, { withYear: true })}（顧客希望）
                </option>
              ))}
              {!preferredDates.includes(form.date) && form.date && <option value={form.date}>{form.date}</option>}
            </select>
          </Field>
          <Field label="其他日期（選填，覆蓋上面）">
            <input type="date" className={inputClass} onChange={(e) => e.target.value && onDateChange(e.target.value)} />
          </Field>
          <Field label="預約時間">
            <select className={inputClass} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })}>
              {ALL_SLOTS.map((t) => (
                <option key={t} value={t}>
                  {t}
                  {preferredSlotsForDate.includes(t) ? '（顧客希望）' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="設計師">
            <select className={inputClass} value={form.designer} onChange={(e) => setForm({ ...form, designer: e.target.value })}>
              <DesignerOptions designers={designers} current={form.designer} all={catalog.designers} />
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
        );
      })()}

      {(mode === 'decline' || mode === 'cancel') && (
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <h2 className="font-semibold text-gray-900">{mode === 'decline' ? '婉拒這筆預約' : '取消這筆預約'}</h2>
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
        <ul className="space-y-1 text-xs text-gray-700">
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
