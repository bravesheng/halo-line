'use client';

import type { Liff } from '@line/liff';
import { useEffect, useState } from 'react';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; liff: Liff; displayName: string; contextType: string; inClient: boolean };

/**
 * Phase 0：確認 LIFF 初始化、身分、聊天室環境與後端驗證都正常。
 * Phase 1 會在這裡放七步驟的預約表單。
 */
export function LiffBookingShell({ liffId }: { liffId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [apiResult, setApiResult] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!liffId) throw new Error('缺少 NEXT_PUBLIC_LIFF_ID_BOOK');
        const { default: liff } = await import('@line/liff');
        await liff.init({ liffId, withLoginOnExternalBrowser: true });
        if (!liff.isLoggedIn()) {
          liff.login();
          return;
        }
        const profile = await liff.getProfile();
        if (cancelled) return;
        setState({
          status: 'ready',
          liff,
          displayName: profile.displayName,
          contextType: liff.getContext()?.type ?? 'unknown',
          inClient: liff.isInClient(),
        });
      } catch (e) {
        if (!cancelled) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liffId]);

  async function testBackend() {
    if (state.status !== 'ready') return;
    const idToken = state.liff.getIDToken();
    if (!idToken) {
      setApiResult('取不到 ID token，請確認 LIFF 的 scopes 有勾 openid');
      return;
    }
    const res = await fetch('/api/liff/me', { headers: { authorization: `Bearer ${idToken}` } });
    setApiResult(`${res.status} ${await res.text()}`);
  }

  if (state.status === 'loading') return <main className="p-6 text-center">載入中…</main>;
  if (state.status === 'error') {
    return (
      <main className="p-6">
        <h1 className="text-lg font-bold">無法開啟預約表單</h1>
        <p className="mt-2 text-sm text-red-600">{state.message}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-bold">哈囉沙龍 線上預約</h1>
      <p className="mt-2 text-sm text-gray-600">
        {state.displayName} 您好。預約表單建置中（Phase 1）。
      </p>
      <dl className="mt-4 space-y-1 text-sm">
        <div>
          <dt className="inline text-gray-500">開啟環境：</dt>
          <dd className="inline">
            {state.inClient ? 'LINE 內' : '外部瀏覽器'}／{state.contextType}
          </dd>
        </div>
      </dl>
      <button
        type="button"
        onClick={testBackend}
        className="mt-6 w-full rounded-lg bg-black px-4 py-3 text-white"
      >
        測試後端身分驗證
      </button>
      {apiResult && <pre className="mt-3 whitespace-pre-wrap break-all text-xs">{apiResult}</pre>}
    </main>
  );
}
