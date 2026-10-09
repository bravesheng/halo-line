'use client';

import type { Liff } from '@line/liff';
import { useEffect, useState } from 'react';

export type LiffState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; liff: Liff; idToken: string; displayName: string; inClient: boolean; contextType: string };

/** 初始化 LIFF；外部瀏覽器自動導向 LINE Login */
export function useLiff(liffId: string): LiffState {
  const [state, setState] = useState<LiffState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!liffId) throw new Error('缺少 LIFF ID 設定');
        const { default: liff } = await import('@line/liff');
        await liff.init({ liffId, withLoginOnExternalBrowser: true });
        if (!liff.isLoggedIn()) {
          liff.login();
          return;
        }
        const idToken = liff.getIDToken();
        if (!idToken) throw new Error('取不到 ID token，請確認 LIFF 的 scopes 有勾選 openid');
        const profile = await liff.getProfile();
        if (cancelled) return;
        setState({
          status: 'ready',
          liff,
          idToken,
          displayName: profile.displayName,
          inClient: liff.isInClient(),
          contextType: liff.getContext()?.type ?? 'unknown',
        });
      } catch (e) {
        if (!cancelled) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liffId]);

  return state;
}
