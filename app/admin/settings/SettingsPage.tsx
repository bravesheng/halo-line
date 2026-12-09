'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAdminUser, useReloadCatalog } from '@/components/admin/AdminShell';
import { Notice, inputClass } from '@/components/liff/ui';
import {
  SERVICE_DURATION_MAX_MINUTES,
  SERVICE_DURATION_MIN_MINUTES,
  selectableServices,
  serviceGroups,
  type Catalog,
  type CatalogItem,
  type ServiceItem,
} from '@/lib/catalog';

type EditTarget =
  | { kind: 'category'; id: number; label: string }
  | { kind: 'service'; id: number; label: string; categoryId: number; durationInput: string }
  | { kind: 'designer'; id: number; label: string };

type ServiceDraft = { label: string; duration: string };

function parseDurationInput(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const n = Number(trimmed);
  if (n < SERVICE_DURATION_MIN_MINUTES || n > SERVICE_DURATION_MAX_MINUTES) return { ok: false };
  return { ok: true, value: n };
}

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

function AddRow({
  placeholder,
  value,
  disabled,
  onChange,
  onAdd,
}: {
  placeholder: string;
  value: string;
  disabled: boolean;
  onChange: (v: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex gap-2">
      <input className={inputClass} placeholder={placeholder} value={value} maxLength={20} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        disabled={disabled || !value.trim()}
        className="shrink-0 rounded-lg bg-gray-900 px-4 text-sm text-white disabled:opacity-40"
        onClick={onAdd}
      >
        新增
      </button>
    </div>
  );
}

function ServiceAddRow({
  categoryLabel,
  draft,
  disabled,
  onChange,
  onAdd,
}: {
  categoryLabel: string;
  draft: ServiceDraft;
  disabled: boolean;
  onChange: (next: ServiceDraft) => void;
  onAdd: (durationMinutes: number | null) => void;
}) {
  const parsed = parseDurationInput(draft.duration);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <input
          className={`${inputClass} min-w-[140px] flex-1`}
          placeholder={`在「${categoryLabel}」新增細項，例如：基礎洗髮`}
          value={draft.label}
          maxLength={20}
          onChange={(e) => onChange({ ...draft, label: e.target.value })}
        />
        <input
          type="number"
          inputMode="numeric"
          min={SERVICE_DURATION_MIN_MINUTES}
          max={SERVICE_DURATION_MAX_MINUTES}
          step={5}
          className={`${inputClass} w-28 shrink-0`}
          placeholder="分鐘(選填)"
          aria-label="參考分鐘數（選填）"
          value={draft.duration}
          onChange={(e) => onChange({ ...draft, duration: e.target.value })}
        />
        <button
          type="button"
          disabled={disabled || !draft.label.trim() || !parsed.ok}
          className="shrink-0 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white disabled:opacity-40"
          onClick={() => parsed.ok && onAdd(parsed.value)}
        >
          新增
        </button>
      </div>
      {!parsed.ok && (
        <p className="text-xs text-red-600">
          參考時間請填 {SERVICE_DURATION_MIN_MINUTES}～{SERVICE_DURATION_MAX_MINUTES} 的整數分鐘（留空代表不設時間）
        </p>
      )}
    </div>
  );
}

/**
 * 服務（大項＋細項）與設計師清單維護。
 * 擁有者可改；CATALOG_EDIT_BY_STAFF 開啟時所有後台人員都可改。
 */
export function SettingsPage() {
  const me = useAdminUser();
  const reloadCatalog = useReloadCatalog();
  const canEdit = me?.canEditCatalog === true;
  const [data, setData] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [newService, setNewService] = useState<Record<number, ServiceDraft>>({});
  const [newDesigner, setNewDesigner] = useState('');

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
  async function call(method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, done: string): Promise<boolean> {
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

  const groups = serviceGroups(data, { includeInactive: true });
  const hasSelectable = selectableServices(data).length > 0;
  const isEditing = (kind: EditTarget['kind'], id: number) => editing?.kind === kind && editing.id === id;

  /** 共用的「編輯中」列：輸入框＋（細項可填參考時間與大項）＋儲存／取消 */
  function renderEditRow(target: EditTarget, path: string, extra?: Record<string, unknown>) {
    const durationParsed = target.kind === 'service' ? parseDurationInput(target.durationInput) : { ok: true as const, value: null };
    return (
      <div className="w-full space-y-1">
        <div className="flex w-full flex-wrap items-center gap-2">
          <input
            className={`${inputClass} min-w-[120px] flex-1`}
            value={target.label}
            maxLength={20}
            autoFocus
            onChange={(e) => setEditing({ ...target, label: e.target.value })}
          />
          {target.kind === 'service' && (
            <>
              <input
                type="number"
                inputMode="numeric"
                min={SERVICE_DURATION_MIN_MINUTES}
                max={SERVICE_DURATION_MAX_MINUTES}
                step={5}
                className={`${inputClass} w-28 shrink-0`}
                placeholder="分鐘(選填)"
                aria-label="參考分鐘數（選填）"
                value={target.durationInput}
                onChange={(e) => setEditing({ ...target, durationInput: e.target.value })}
              />
              <select
                className={`${inputClass} w-auto`}
                value={target.categoryId}
                onChange={(e) => setEditing({ ...target, categoryId: Number(e.target.value) })}
              >
                {data!.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                    {c.isActive ? '' : '（已停用）'}
                  </option>
                ))}
              </select>
            </>
          )}
          <SmallButton
            disabled={busy || !target.label.trim() || !durationParsed.ok}
            onClick={() => {
              if (!durationParsed.ok) return;
              const payload: Record<string, unknown> = {
                label: target.label,
                ...(target.kind === 'service' ? { durationMinutes: durationParsed.value } : {}),
                ...extra,
              };
              void call('PATCH', path, payload, '已更新').then((ok) => ok && setEditing(null));
            }}
          >
            儲存
          </SmallButton>
          <SmallButton onClick={() => setEditing(null)}>取消</SmallButton>
        </div>
        {!durationParsed.ok && (
          <p className="text-xs text-red-600">
            參考時間請填 {SERVICE_DURATION_MIN_MINUTES}～{SERVICE_DURATION_MAX_MINUTES} 的整數分鐘（留空代表不設時間）
          </p>
        )}
      </div>
    );
  }

  function renderControls(opts: {
    path: string;
    label: string;
    isActive: boolean;
    first: boolean;
    last: boolean;
    editLabel?: string;
    onRename: () => void;
  }) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        <SmallButton disabled={busy || opts.first} onClick={() => void call('PATCH', opts.path, { move: 'up' }, '已調整順序')}>
          ↑
        </SmallButton>
        <SmallButton disabled={busy || opts.last} onClick={() => void call('PATCH', opts.path, { move: 'down' }, '已調整順序')}>
          ↓
        </SmallButton>
        <SmallButton disabled={busy} onClick={opts.onRename}>
          {opts.editLabel ?? '改名'}
        </SmallButton>
        <SmallButton disabled={busy} onClick={() => void call('PATCH', opts.path, { isActive: !opts.isActive }, opts.isActive ? '已停用' : '已啟用')}>
          {opts.isActive ? '停用' : '啟用'}
        </SmallButton>
        <SmallButton
          disabled={busy}
          onClick={() => {
            if (window.confirm(`確定要刪除「${opts.label}」嗎？刪除後無法復原。\n（已被預約用過的項目無法刪除，請改用停用）`)) {
              void call('DELETE', opts.path, undefined, '已刪除');
            }
          }}
        >
          刪除
        </SmallButton>
      </div>
    );
  }

  function renderService(s: ServiceItem, categoryId: number, i: number, count: number) {
    const path = `/api/admin/catalog/services/${s.id}`;
    return (
      <li key={s.id} className="flex items-center gap-2 py-2 pl-3 pr-2">
        {isEditing('service', s.id) && editing?.kind === 'service' ? (
          renderEditRow(editing, path, editing.categoryId !== categoryId ? { categoryId: editing.categoryId } : undefined)
        ) : (
          <>
            <span className={`min-w-0 flex-1 truncate ${s.isActive ? 'text-gray-900' : 'text-gray-500 line-through'}`}>{s.label}</span>
            {s.durationMinutes !== null && s.durationMinutes > 0 && (
              <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-xs text-rose-800">{s.durationMinutes} 分</span>
            )}
            {!s.isActive && <span className="shrink-0 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">已停用</span>}
            {canEdit &&
              renderControls({
                path,
                label: s.label,
                isActive: s.isActive,
                first: i === 0,
                last: i === count - 1,
                editLabel: '編輯',
                onRename: () =>
                  setEditing({
                    kind: 'service',
                    id: s.id,
                    label: s.label,
                    categoryId,
                    durationInput: s.durationMinutes !== null ? String(s.durationMinutes) : '',
                  }),
              })}
          </>
        )}
      </li>
    );
  }

  function renderDesigner(d: CatalogItem, i: number, count: number) {
    const path = `/api/admin/catalog/designers/${d.id}`;
    return (
      <li key={d.id} className="flex items-center gap-2 px-3 py-2">
        {isEditing('designer', d.id) && editing?.kind === 'designer' ? (
          renderEditRow(editing, path)
        ) : (
          <>
            <span className={`min-w-0 flex-1 truncate ${d.isActive ? 'text-gray-900' : 'text-gray-500 line-through'}`}>{d.label}</span>
            {!d.isActive && <span className="shrink-0 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">已停用</span>}
            {canEdit &&
              renderControls({
                path,
                label: d.label,
                isActive: d.isActive,
                first: i === 0,
                last: i === count - 1,
                onRename: () => setEditing({ kind: 'designer', id: d.id, label: d.label }),
              })}
          </>
        )}
      </li>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-gray-900">設定</h1>
      {toast && <Notice kind="success">{toast}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!canEdit && <Notice kind="info">只有擁有者可以修改服務項目與設計師。</Notice>}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-800">服務項目</h2>
          <p className="text-xs text-gray-700">
            分成「大項」與底下的「細項」，顧客表單依大項分組顯示細項，可跨大項複選。可為細項填寫參考時間（分鐘，選填），預約時會自動加總顯示預估總時間。停用後不再出現在表單，舊預約仍會顯示原名稱；沒被預約用過的項目可以直接刪除。
          </p>
        </div>
        {!hasSelectable && <Notice kind="error">目前沒有任何可選的細項，顧客表單無法選服務。請在大項底下新增細項。</Notice>}

        {groups.map((g, gi) => {
          const cat = g.category;
          const catPath = `/api/admin/catalog/categories/${cat.id}`;
          const draft = newService[cat.id] ?? { label: '', duration: '' };
          return (
            <div key={cat.id} className="rounded-xl border border-gray-200 bg-white">
              <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2 text-sm">
                {isEditing('category', cat.id) && editing?.kind === 'category' ? (
                  renderEditRow(editing, catPath)
                ) : (
                  <>
                    <span className={`min-w-0 flex-1 truncate font-semibold ${cat.isActive ? 'text-gray-900' : 'text-gray-500 line-through'}`}>
                      {cat.label}
                    </span>
                    {!cat.isActive && <span className="shrink-0 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-700">已停用</span>}
                    {canEdit &&
                      renderControls({
                        path: catPath,
                        label: cat.label,
                        isActive: cat.isActive,
                        first: gi === 0,
                        last: gi === groups.length - 1,
                        onRename: () => setEditing({ kind: 'category', id: cat.id, label: cat.label }),
                      })}
                  </>
                )}
              </div>
              <ul className="divide-y divide-gray-100 text-sm">
                {g.services.length === 0 && <li className="px-3 py-2 text-gray-700">還沒有細項</li>}
                {g.services.map((s, i) => renderService(s, cat.id, i, g.services.length))}
              </ul>
              {canEdit && (
                <div className="border-t border-gray-100 p-2">
                  <ServiceAddRow
                    categoryLabel={cat.label}
                    draft={draft}
                    disabled={busy}
                    onChange={(next) => setNewService({ ...newService, [cat.id]: next })}
                    onAdd={(durationMinutes) => {
                      void call(
                        'POST',
                        '/api/admin/catalog/services',
                        { label: draft.label, categoryId: cat.id, durationMinutes },
                        '已新增細項',
                      ).then((ok) => ok && setNewService((n) => ({ ...n, [cat.id]: { label: '', duration: '' } })));
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}

        {canEdit && (
          <AddRow
            placeholder="新增大項，例如：洗髮"
            value={newCategory}
            disabled={busy}
            onChange={setNewCategory}
            onAdd={() => {
              void call('POST', '/api/admin/catalog/categories', { label: newCategory }, '已新增大項').then((ok) => ok && setNewCategory(''));
            }}
          />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-gray-800">設計師</h2>
        <p className="text-xs text-gray-700">停用後顧客與店家都選不到；至少要保留一位。沒被預約指定過的設計師可以直接刪除。</p>
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
          {data.designers.length === 0 && <li className="px-3 py-2 text-gray-700">還沒有資料</li>}
          {data.designers.map((d, i) => renderDesigner(d, i, data.designers.length))}
        </ul>
        {canEdit && (
          <AddRow
            placeholder="新增設計師名稱"
            value={newDesigner}
            disabled={busy}
            onChange={setNewDesigner}
            onAdd={() => {
              void call('POST', '/api/admin/catalog/designers', { label: newDesigner }, '已新增設計師').then((ok) => ok && setNewDesigner(''));
            }}
          />
        )}
      </section>
    </div>
  );
}
