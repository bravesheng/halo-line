'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useCatalog } from '@/components/admin/AdminShell';
import { relativeTime } from '@/components/admin/format';
import { Chip, Field, Notice, PrimaryButton, SecondaryButton, inputClass } from '@/components/liff/ui';
import { SERVICE_TARGETS } from '@/config/salon';
import { formatDateZh, isClosedDay, isYmd, todayYmd } from '@/lib/booking/dates';
import { ALL_SLOTS } from '@/lib/booking/slots';
import { activeItems, displayEstimatedDuration, serviceChipLabel, serviceGroups, sumServiceDuration } from '@/lib/catalog';

interface Customer {
  lineUserId: string;
  displayName: string;
  pictureUrl: string;
  lastName: string;
  lastPhone: string;
  isFollowing: boolean;
  bookingCount: number;
  updatedAt: string;
}

interface FormState {
  customerName: string;
  phone: string;
  serviceTarget: string;
  services: string[];
  designer: string;
  date: string;
  startTime: string;
  note: string;
}

const EMPTY_FORM: FormState = {
  customerName: '',
  phone: '',
  serviceTarget: SERVICE_TARGETS[0].code,
  services: [],
  /** 選顧客時帶入第一位可選的設計師 */
  designer: '',
  date: '',
  startTime: ALL_SLOTS[0],
  note: '',
};

const shortId = (id: string) => `${id.slice(0, 5)}…${id.slice(-4)}`;

function Avatar({ url, size }: { url: string; size: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${size} shrink-0 rounded-full`} />
  ) : (
    <span className={`${size} shrink-0 rounded-full bg-gray-200`} />
  );
}

/** 店家代客建立預約：先挑顧客（只能選已加好友者），再填服務與時間，建立後直接成立為已確認並通知顧客 */
export function NewBooking() {
  const catalog = useCatalog();
  const groups = serviceGroups(catalog).filter((g) => g.services.length > 0);
  const services = groups.flatMap((g) => g.services);
  const designers = activeItems(catalog.designers);
  const [q, setQ] = useState('');
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [picked, setPicked] = useState<Customer | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ id: number; notified: boolean } | null>(null);
  // 送出時才產生；同一次填寫重送都用同一把 key，避免網路重試建出兩筆
  const idempotencyKey = useRef('');

  useEffect(() => {
    if (picked) return;
    const ctrl = new AbortController();
    const timer = setTimeout(
      () => {
        fetch(`/api/admin/customers?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
          .then(async (r) => {
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `讀取失敗 (${r.status})`);
            return (await r.json()) as { customers: Customer[] };
          })
          .then((d) => setCustomers(d.customers))
          .catch((e) => {
            if (e instanceof DOMException && e.name === 'AbortError') return;
            setError(e instanceof Error ? e.message : String(e));
          });
      },
      q ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, picked]);

  function pick(c: Customer) {
    setPicked(c);
    setError('');
    setForm({ ...EMPTY_FORM, designer: designers[0]?.code ?? '', customerName: c.lastName || c.displayName, phone: c.lastPhone });
    idempotencyKey.current = '';
  }

  function backToList() {
    setPicked(null);
    setError('');
  }

  function reset() {
    setPicked(null);
    setDone(null);
    setError('');
    setForm(EMPTY_FORM);
    idempotencyKey.current = '';
  }

  function toggleService(code: string) {
    const next = new Set(form.services);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    // 依清單順序存，與顧客表單一致
    setForm({ ...form, services: services.filter((s) => next.has(s.code)).map((s) => s.code) });
  }

  const today = todayYmd();
  const dateValid = isYmd(form.date);
  const dateOk = dateValid && form.date >= today;
  const closed = dateValid && isClosedDay(form.date);
  const canSubmit =
    !busy &&
    picked !== null &&
    form.services.length > 0 &&
    form.designer !== '' &&
    dateOk &&
    form.customerName.trim() !== '' &&
    form.phone.trim() !== '';

  async function submit() {
    if (!picked || !canSubmit) return;
    setBusy(true);
    setError('');
    try {
      if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
      const r = await fetch('/api/admin/bookings', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'idempotency-key': idempotencyKey.current },
        body: JSON.stringify({
          lineUserId: picked.lineUserId,
          customerName: form.customerName,
          phone: form.phone,
          serviceTarget: form.serviceTarget,
          services: form.services,
          designer: form.designer,
          date: form.date,
          startTime: form.startTime,
          note: form.note.trim() || undefined,
        }),
      });
      const data = (await r.json().catch(() => ({}))) as { id?: number; notified?: boolean; error?: string };
      if (!r.ok || !data.id) throw new Error(data.error ?? `建立失敗 (${r.status})`);
      setDone({ id: data.id, notified: data.notified === true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-gray-900">新增預約</h1>
        <Notice kind="success">
          已建立預約 #{done.id}：{form.customerName}，{formatDateZh(form.date, { withYear: true })} {form.startTime}
          {done.notified ? '，並已用 LINE 通知顧客。' : '。'}
        </Notice>
        {!done.notified && <Notice kind="error">LINE 通知沒有送出，請改用電話告知顧客預約時間。</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <SecondaryButton onClick={reset}>再建立一筆</SecondaryButton>
          <Link
            href={`/admin/bookings/${done.id}`}
            className="block w-full rounded-xl bg-rose-700 px-4 py-3 text-center text-base font-semibold text-white"
          >
            查看預約
          </Link>
        </div>
      </div>
    );
  }

  if (!picked) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-gray-900">新增預約</h1>
        <p className="text-sm text-gray-700">
          先選顧客。只能為已加入官方帳號的顧客建立；建立後直接成立為「已確認」，並以 LINE 通知顧客。
          找不到人時，請顧客傳一則訊息（貼圖也可以）給官方帳號，幾秒後就搜得到。
        </p>
        {error && <Notice kind="error">{error}</Notice>}
        <input
          className={inputClass}
          placeholder="搜尋 LINE 名稱、姓名或電話"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
        {customers === null && !error && <p className="text-sm text-gray-700">載入中…</p>}
        {customers && (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
            {customers.length === 0 && (
              <li className="px-3 py-2 text-gray-700">{q.trim() ? '找不到符合的顧客；請顧客傳一則訊息（貼圖也可以）給官方帳號，幾秒後再搜尋' : '還沒有顧客資料；請顧客先把官方帳號加為好友，或傳一則訊息給官方帳號'}</li>
            )}
            {customers.map((c) => (
              <li key={c.lineUserId}>
                <button
                  type="button"
                  disabled={!c.isFollowing}
                  onClick={() => pick(c)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left active:bg-gray-50 disabled:opacity-60"
                >
                  <Avatar url={c.pictureUrl} size="h-9 w-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {c.displayName || '（無名稱）'}
                      {c.lastName && c.lastName !== c.displayName ? `（${c.lastName}）` : ''}
                    </span>
                    <span className="block truncate text-xs text-gray-700">
                      {c.lastPhone ? `${c.lastPhone} · ` : ''}
                      {c.bookingCount} 筆預約 · {relativeTime(c.updatedAt)}
                    </span>
                  </span>
                  {c.isFollowing ? (
                    <span className="shrink-0 text-xs text-gray-500">選擇 ›</span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">已封鎖</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">新增預約</h1>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar url={picked.pictureUrl} size="h-9 w-9" />
          <div className="min-w-0">
            <div className="truncate font-medium">{picked.displayName || '（無名稱）'}</div>
            <div className="text-xs text-gray-700">
              {shortId(picked.lineUserId)} · 另有 {picked.bookingCount} 筆預約
            </div>
          </div>
        </div>
        <button type="button" className="shrink-0 text-xs text-blue-700 underline" onClick={backToList}>
          換一位
        </button>
      </div>
      {error && <Notice kind="error">{error}</Notice>}

      <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
        <Field label="顧客姓名">
          <input
            className={inputClass}
            value={form.customerName}
            maxLength={30}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
          />
        </Field>
        <Field label="聯絡電話" hint="手機 09 開頭共 10 碼">
          <input type="tel" className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <Field label="服務對象">
          <select className={inputClass} value={form.serviceTarget} onChange={(e) => setForm({ ...form, serviceTarget: e.target.value })}>
            {SERVICE_TARGETS.map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <div>
          <span className="text-sm font-medium text-gray-700">服務項目</span>
          {groups.length === 0 && <p className="mt-1 text-xs text-red-600">目前沒有可選的服務細項，請先到「設定」新增。</p>}
          {groups.map((g) => (
            <div key={g.category.id} className="mt-2">
              <p className="mb-1 border-l-4 border-rose-700 pl-2 text-sm font-bold leading-tight text-gray-900">{g.category.label}</p>
              <div className="flex flex-wrap gap-2">
                {g.services.map((s) => (
                  <Chip key={s.code} active={form.services.includes(s.code)} onClick={() => toggleService(s.code)}>
                    {serviceChipLabel(s)}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
          {groups.length > 0 && (
            <p className="mt-2 text-xs text-gray-700">
              預估總時間：
              <span className={sumServiceDuration(form.services, services) > 0 ? 'font-semibold text-rose-800' : 'text-gray-600'}>
                {displayEstimatedDuration(form.services, services)}
              </span>
              （參考時間，實際依現場髮況為準）
            </p>
          )}
        </div>
        <Field label="設計師">
          <select className={inputClass} value={form.designer} onChange={(e) => setForm({ ...form, designer: e.target.value })}>
            {designers.length === 0 && <option value="">（沒有可選的設計師，請先到「設定」新增）</option>}
            {designers.map((d) => (
              <option key={d.code} value={d.code}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="日期" hint={closed ? '這天是公休日（週三、週四），請確認店內真的有開' : undefined}>
          <input type="date" className={inputClass} min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </Field>
        {form.date && !dateOk && <p className="text-xs text-red-600">日期不能是過去的日期</p>}
        <Field label="預約時間">
          <select className={inputClass} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })}>
            {ALL_SLOTS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="店內備註（顧客看不到）">
          <input className={inputClass} value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <SecondaryButton onClick={backToList}>返回</SecondaryButton>
          <PrimaryButton disabled={!canSubmit} onClick={submit}>
            {busy ? '處理中…' : '建立並通知顧客'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
