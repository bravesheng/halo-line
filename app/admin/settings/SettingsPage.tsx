'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdminUser, useReloadCatalog } from '@/components/admin/AdminShell';
import { Notice, inputClass } from '@/components/liff/ui';
import type { Catalog, CatalogItem, CatalogKind } from '@/lib/catalog';

const SECTIONS: Array<{ kind: CatalogKind; path: 'services' | 'designers'; key: keyof Catalog; title: string; hint: string }> = [
  {
    kind: 'service',
    path: 'services',
    key: 'services',
    title: '服務項目',
    hint: '顧客預約表單與後台的服務選項。停用後不再出現在表單，舊預約仍會顯示原名稱。',
  },
  {
    kind: 'designer',
    path: 'designers',
    key: 'designers',
    title: '設計師',
    hint: '停用後顧客與店家都選不到；至少要保留一位。',
  },
];

function SmallButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: string }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** 服務項目與設計師清單維護：擁有者可改；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員都可改 */
export function SettingsPage() {
  const me = useAdminUser();
  const reloadCatalog = useReloadCatalog();
  const canEdit = me?.canEditCatalog === true;
  const [data, setData] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ kind: CatalogKind; id: number; label: string } | null>(null);
  const [newLabel, setNewLabel] = useState<Record<CatalogKind, string>>({ service: '', designer: '' });

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/catalog');
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `讀取失敗 (${r.status})`);
    setData((await r.json()) as Catalog);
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

  /** 呼叫後重新讀取清單，並更新其他頁面用的名稱 */
  async function call(method: 'POST' | 'PATCH', path: string, body: unknown, done: string): Promise<boolean> {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `操作失敗 (${r.status})`);
      setToast(done);
      await load();
      await reloadCatalog();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-gray-700">載入中…</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-gray-900">設定</h1>
      {toast && <Notice kind="success">{toast}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!canEdit && <Notice kind="info">只有擁有者可以修改服務項目與設計師。</Notice>}

      {SECTIONS.map((sec) => {
        const items: CatalogItem[] = data[sec.key];
        return (
          <section key={sec.kind} className="space-y-2">
            <h2 className="text-sm font-semibold text-gray-800">{sec.title}</h2>
            <p className="text-xs text-gray-700">{sec.hint}</p>
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
              {items.length === 0 && <li className="px-3 py-2 text-gray-700">還沒有資料</li>}
              {items.map((it, i) => {
                const isEditing = editing?.kind === sec.kind && editing.id === it.id;
                const itemPath = `/api/admin/catalog/${sec.path}/${it.id}`;
                return (
                  <li key={it.id} className="flex items-center gap-2 px-3 py-2">
                    {isEditing ? (
                      <>
                        <input
                          className={inputClass}
                          value={editing.label}
                          maxLength={20}
                          autoFocus
                          onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                        />
                        <SmallButton
                          disabled={busy || !editing.label.trim()}
                          onClick={() => {
                            void call('PATCH', itemPath, { label: editing.label }, '已改名').then((ok) => ok && setEditing(null));
                          }}
                        >
                          儲存
                        </SmallButton>
                        <SmallButton onClick={() => setEditing(null)}>取消</SmallButton>
                      </>
                    ) : (
                      <>
                        <span className={`min-w-0 flex-1 truncate ${it.isActive ? 'text-gray-900' : 'text-gray-700 line-through'}`}>
                          {it.label}
                        </span>
                        {!it.isActive && <span className="shrink-0 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">已停用</span>}
                        {canEdit && (
                          <div className="flex shrink-0 items-center gap-1">
                            <SmallButton disabled={busy || i === 0} onClick={() => void call('PATCH', itemPath, { move: 'up' }, '已調整順序')}>
                              ↑
                            </SmallButton>
                            <SmallButton
                              disabled={busy || i === items.length - 1}
                              onClick={() => void call('PATCH', itemPath, { move: 'down' }, '已調整順序')}
                            >
                              ↓
                            </SmallButton>
                            <SmallButton disabled={busy} onClick={() => setEditing({ kind: sec.kind, id: it.id, label: it.label })}>
                              改名
                            </SmallButton>
                            <SmallButton
                              disabled={busy}
                              onClick={() => void call('PATCH', itemPath, { isActive: !it.isActive }, it.isActive ? '已停用' : '已啟用')}
                            >
                              {it.isActive ? '停用' : '啟用'}
                            </SmallButton>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {canEdit && (
              <div className="flex gap-2">
                <input
                  className={inputClass}
                  placeholder={`新增${sec.title}名稱`}
                  value={newLabel[sec.kind]}
                  maxLength={20}
                  onChange={(e) => setNewLabel({ ...newLabel, [sec.kind]: e.target.value })}
                />
                <button
                  type="button"
                  disabled={busy || !newLabel[sec.kind].trim()}
                  className="shrink-0 rounded-lg bg-gray-900 px-4 text-sm text-white disabled:opacity-40"
                  onClick={() => {
                    void call('POST', `/api/admin/catalog/${sec.path}`, { label: newLabel[sec.kind] }, `已新增${sec.title}`).then(
                      (ok) => ok && setNewLabel((n) => ({ ...n, [sec.kind]: '' })),
                    );
                  }}
                >
                  新增
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
