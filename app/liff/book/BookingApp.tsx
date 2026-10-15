'use client';

import { useEffect, useRef, useState } from 'react';
import { BookingForm, type FormOptions, type FormValues } from './BookingForm';
import { Notice, PrimaryButton } from '@/components/liff/ui';
import { useLiff } from '@/components/liff/useLiff';

type Phase =
  | { kind: 'form' }
  | { kind: 'done'; code: string; sent: boolean }
  | { kind: 'blocked'; openBookings: FormOptions['openBookings'] };

export function BookingApp({ liffId }: { liffId: string }) {
  const liffState = useLiff(liffId);
  const [options, setOptions] = useState<FormOptions | null>(null);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  // 送出時才產生（預渲染階段不能呼叫 crypto.randomUUID）；同一次填寫重送都用同一把 key
  const idempotencyKey = useRef('');

  useEffect(() => {
    if (liffState.status !== 'ready') return;
    fetch('/api/liff/options', { headers: { authorization: `Bearer ${liffState.idToken}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `載入失敗 (${res.status})`);
        return (await res.json()) as FormOptions;
      })
      .then((o) => {
        setOptions(o);
        if (o.openBookings.length >= 2) setPhase({ kind: 'blocked', openBookings: o.openBookings });
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : String(e)));
  }, [liffState]);

  async function submit(values: FormValues) {
    if (liffState.status !== 'ready') return;
    setSubmitting(true);
    setSubmitError('');
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    try {
      const res = await fetch('/api/liff/bookings', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${liffState.idToken}`,
          'idempotency-key': idempotencyKey.current,
        },
        body: JSON.stringify(values),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: number; code?: string; message?: string; error?: string };
      if (!res.ok || !data.id || !data.message) throw new Error(data.error ?? `送出失敗 (${res.status})`);

      // 以顧客名義把「預約申請 #編號」送進聊天室，讓後端能用免費的 Reply 回覆摘要
      let sent = false;
      const { liff, inClient, contextType } = liffState;
      if (inClient && contextType !== 'external' && contextType !== 'none') {
        try {
          await liff.sendMessages([{ type: 'text', text: data.message }]);
          sent = true;
        } catch (e) {
          console.warn('sendMessages failed', e);
        }
      }
      if (!sent) {
        await fetch(`/api/liff/bookings/${data.id}/summary-fallback`, {
          method: 'POST',
          headers: { authorization: `Bearer ${liffState.idToken}` },
        }).catch(() => undefined);
      }
      setPhase({ kind: 'done', code: data.code ?? `#${data.id}`, sent });
      if (sent && inClient) setTimeout(() => liff.closeWindow(), 1500);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (liffState.status === 'loading') return <main className="p-6 text-center text-gray-700">載入中…</main>;
  if (liffState.status === 'error') {
    return (
      <main className="p-6">
        <h1 className="text-lg font-bold text-gray-900">無法開啟預約表單</h1>
        <p className="mt-2 text-sm text-red-600">{liffState.message}</p>
      </main>
    );
  }
  if (loadError) {
    return (
      <main className="p-6">
        <Notice kind="error">{loadError}</Notice>
      </main>
    );
  }
  if (!options) return <main className="p-6 text-center text-gray-700">載入中…</main>;

  if (phase.kind === 'done') {
    return (
      <main className="mx-auto max-w-md p-6 text-center">
        <div className="text-5xl">✅</div>
        <h1 className="mt-3 text-xl font-bold text-gray-900">預約申請已送出</h1>
        <p className="mt-2 text-gray-700">編號 {phase.code}</p>
        <p className="mt-4 text-sm text-gray-700">
          {phase.sent
            ? '請回到聊天室查看預約摘要，店家確認後會再通知您。'
            : '預約摘要會以 LINE 訊息傳給您，店家確認後會再通知您。'}
        </p>
        {liffState.inClient && (
          <div className="mt-6">
            <PrimaryButton onClick={() => liffState.liff.closeWindow()}>回到聊天室</PrimaryButton>
          </div>
        )}
      </main>
    );
  }

  if (phase.kind === 'blocked') {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-lg font-bold text-gray-900">您已有進行中的預約</h1>
        <p className="mt-2 text-sm text-gray-700">
          編號 {phase.openBookings.map((b) => `#${b.id}`).join('、')} 正在等待店家處理。請等候確認通知，或來電{' '}
          {options.store.phones[0]} 更改。
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-4">
      <header className="mb-4">
        <h1 className="text-xl font-bold text-gray-900">{options.store.name}</h1>
        <p className="text-xs text-gray-700">線上預約 · 營業時間 {options.store.hoursText}</p>
      </header>
      <BookingForm options={options} submitting={submitting} error={submitError} onSubmit={submit} />
    </main>
  );
}
