'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdminUser } from '@/components/admin/AdminShell';
import {
  detectPushSupport,
  getExistingSubscription,
  subscribeToPush,
  unsubscribeFromPush,
  type PushSupport,
} from '@/components/admin/push-client';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/liff/ui';

interface Config {
  configured: boolean;
  publicKey: string | null;
  subscriptions: Array<{ id: number; endpoint: string; userAgent: string | null; createdAt: string; lastUsedAt: string | null; failures: number }>;
}

const REASON_TEXT: Record<Exclude<PushSupport, { ok: true }>['reason'], string> = {
  in_line: '目前是在 LINE 內開啟。請點右上角「⋮」→「以預設瀏覽器開啟」（iPhone 用 Safari），再依下面步驟加入主畫面。',
  ios_not_standalone: 'iPhone 需要先把後台加入主畫面：Safari 下方「分享」→「加入主畫面」，然後從主畫面的「哈囉後台」圖示開啟，再回到這一頁按「開啟通知」。',
  unsupported: '這個瀏覽器不支援網頁推播，請改用 Safari（iPhone）或 Chrome／Edge（電腦、Android）。',
  insecure: '需要 https 連線。',
};

export function NotifyPage() {
  const me = useAdminUser();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [thisDevice, setThisDevice] = useState<'unknown' | 'on' | 'off'>('unknown');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/push/config');
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `讀取失敗 (${r.status})`);
    setConfig((await r.json()) as Config);
    const sub = await getExistingSubscription().catch(() => null);
    setThisDevice(sub ? 'on' : 'off');
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = detectPushSupport();
        if (!cancelled) setSupport(s);
        await load();
      } catch (e) {
        if (!cancelled) setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function enable() {
    if (!config?.publicKey) return;
    setBusy(true);
    setMsg(null);
    try {
      const sub = await subscribeToPush(config.publicKey);
      const r = await fetch('/api/admin/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `儲存失敗 (${r.status})`);
      setMsg({ kind: 'success', text: '這台裝置已開啟通知。按「送測試通知」確認收得到。' });
      await load();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMsg(null);
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) {
        await fetch('/api/admin/push/subscribe', {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint }),
        });
      }
      setMsg({ kind: 'info', text: '這台裝置已關閉通知。' });
      await load();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/admin/push/test', { method: 'POST' });
      const d = (await r.json()) as { sent?: number; failed?: number; removed?: number; error?: string };
      if (!r.ok) throw new Error(d.error ?? `失敗 (${r.status})`);
      setMsg({
        kind: d.sent ? 'success' : 'info',
        text: d.sent ? `已送出 ${d.sent} 則測試通知，請看通知中心。` : '沒有可用的訂閱，請先在裝置上開啟通知。',
      });
      await load();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-gray-900">通知設定</h1>
      <p className="text-sm text-gray-700">
        新預約、顧客回覆、顧客取消與逾期都會以系統通知送到已開啟通知的裝置，不使用 LINE 額度。每台手機或電腦各自開啟一次。
      </p>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {config && !config.configured && <Notice kind="error">伺服器尚未設定 Web Push 金鑰（WEB_PUSH_*），請聯絡開發者。</Notice>}

      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-3">
        <h2 className="font-semibold text-gray-900">這台裝置</h2>
        {support === null && <p className="text-sm text-gray-700">偵測中…</p>}
        {support && !support.ok && <Notice kind="info">{REASON_TEXT[support.reason]}</Notice>}
        {support?.ok && (
          <>
            <p className="text-sm">
              狀態：{thisDevice === 'on' ? '已開啟' : thisDevice === 'off' ? '未開啟' : '檢查中…'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {thisDevice !== 'on' ? (
                <PrimaryButton onClick={enable} disabled={busy || !config?.publicKey}>
                  {busy ? '處理中…' : '開啟通知'}
                </PrimaryButton>
              ) : (
                <SecondaryButton onClick={disable}>關閉通知</SecondaryButton>
              )}
              <SecondaryButton onClick={test}>送測試通知</SecondaryButton>
            </div>
          </>
        )}
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-3">
        <h2 className="mb-2 font-semibold text-gray-900">{me?.name ?? '我'}已開啟通知的裝置</h2>
        {config && config.subscriptions.length === 0 && <p className="text-sm text-gray-700">還沒有任何裝置</p>}
        <ul className="divide-y divide-gray-100 text-sm">
          {config?.subscriptions.map((s) => (
            <li key={s.id} className="py-2">
              <div className="truncate">{s.userAgent ? describeUa(s.userAgent) : '裝置'}</div>
              <div className="text-xs text-gray-700">
                加入 {new Date(s.createdAt).toLocaleDateString('zh-TW')}
                {s.lastUsedAt ? `・最近送達 ${new Date(s.lastUsedAt).toLocaleString('zh-TW', { hour12: false })}` : ''}
                {s.failures > 0 ? `・連續失敗 ${s.failures} 次` : ''}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
        <h2 className="mb-1 font-semibold text-gray-900">iPhone 設定步驟</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>用 Safari 開啟 halo-line.vercel.app/admin（不要在 LINE 內開）。</li>
          <li>點下方「分享」→「加入主畫面」。</li>
          <li>從主畫面的「哈囉後台」圖示開啟，進入「通知」頁按「開啟通知」並允許。</li>
          <li>按「送測試通知」確認收到。</li>
        </ol>
        <p className="mt-2">電腦：用 Chrome 或 Edge 開後台，直接按「開啟通知」即可。</p>
      </section>
    </div>
  );
}

function describeUa(ua: string): string {
  if (/iPhone/.test(ua)) return 'iPhone（Safari 主畫面）';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Macintosh/.test(ua)) return 'Mac 瀏覽器';
  if (/Windows/.test(ua)) return 'Windows 瀏覽器';
  return ua.slice(0, 60);
}
