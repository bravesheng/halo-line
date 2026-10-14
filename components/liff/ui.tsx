'use client';

import type { ReactNode } from 'react';

export function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={[
        'rounded-full border px-4 py-2 text-sm transition',
        active ? 'border-rose-700 bg-rose-700 text-white' : 'border-gray-300 bg-white text-gray-800',
        disabled ? 'opacity-40' : 'active:scale-95',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({
  onClick,
  disabled,
  children,
  type = 'button',
}: {
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-xl bg-rose-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base text-gray-800"
    >
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-gray-600">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-lg border border-gray-400 px-3 py-2 text-base text-gray-900 placeholder:text-gray-500 focus:border-rose-700 focus:outline-none';

export function Notice({ kind, children }: { kind: 'error' | 'info' | 'success'; children: ReactNode }) {
  const cls = {
    error: 'border-red-200 bg-red-50 text-red-700',
    info: 'border-gray-200 bg-gray-50 text-gray-700',
    success: 'border-green-200 bg-green-50 text-green-800',
  }[kind];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}
