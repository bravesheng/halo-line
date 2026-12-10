'use client';

import { useMemo, useRef, useState } from 'react';
import { Calendar } from './Calendar';
import { Chip, Field, Notice, PrimaryButton, SecondaryButton, inputClass } from '@/components/liff/ui';
import { formatDateZh } from '@/lib/booking/dates';
import { formatPreferredOptions } from '@/lib/booking/format';
import { normalizePhone } from '@/lib/booking/schema';
import { formatSlotStarts, slotsOfPeriod } from '@/lib/booking/slots';
import {
  displayEstimatedDuration,
  formatApproxDurationZh,
  serviceChipLabel,
  sumServiceDuration,
} from '@/lib/catalog';

export interface FormServiceOption {
  code: string;
  label: string;
  durationMinutes?: number | null;
}

export interface FormOptions {
  store: { name: string; phones: string[]; hoursText: string };
  /** 依大項分組的可選細項（空的大項不會出現） */
  serviceGroups: ReadonlyArray<{ label: string; services: ReadonlyArray<FormServiceOption> }>;
  /** 攤平後的細項清單，用來查名稱與參考時間 */
  services: ReadonlyArray<FormServiceOption>;
  designers: ReadonlyArray<{ code: string; label: string }>;
  serviceTargets: ReadonlyArray<{ code: string; label: string }>;
  dates: string[];
  slots: string[];
  profile: { displayName: string; lastName: string; lastPhone: string };
  openBookings: Array<{ id: number; status: string }>;
}

export interface PreferredOptionValue {
  date: string;
  slots: string[];
}

export interface FormValues {
  services: string[];
  designer: string | null;
  preferredOptions: PreferredOptionValue[];
  serviceTarget: string;
  customerName: string;
  phone: string;
  /** 特殊需求，選填 */
  customerNote: string;
}

const STEPS = ['服務內容', '設計師', '希望日期與時段', '服務對象與聯絡資料', '確認'] as const;

type Contact = { customerName: string; phone: string };
/** 「本人」與「家人／朋友」的姓名電話分開記：切換服務對象時各自帶回 */
type ContactGroup = 'self' | 'other';
const groupOf = (target: string): ContactGroup => (target === 'self' ? 'self' : 'other');

function toggle(list: string[], v: string): string[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

export function BookingForm({
  options,
  submitting,
  error,
  onSubmit,
}: {
  options: FormOptions;
  submitting: boolean;
  error: string;
  onSubmit: (values: FormValues) => void;
}) {
  const [step, setStep] = useState(0);
  // 「本人」預填上次填的姓名電話（或 LINE 名稱）；「家人／朋友」留空由顧客填
  const selfContact: Contact = {
    customerName: options.profile.lastName || options.profile.displayName || '',
    phone: options.profile.lastPhone || '',
  };
  const [values, setValues] = useState<FormValues>({
    services: [],
    designer: null,
    preferredOptions: [{ date: '', slots: [] }],
    serviceTarget: 'self',
    ...selfContact,
    customerNote: '',
  });
  const [agreed, setAgreed] = useState(false);
  const contactMemo = useRef<Record<ContactGroup, Contact>>({ self: selfContact, other: { customerName: '', phone: '' } });

  /** 切換服務對象：本人 ↔ 家人／朋友 之間切換時，各自記住並帶回已輸入的姓名電話 */
  function pickTarget(code: string) {
    setValues((v) => {
      const from = groupOf(v.serviceTarget);
      const to = groupOf(code);
      if (from === to) return { ...v, serviceTarget: code };
      contactMemo.current[from] = { customerName: v.customerName, phone: v.phone };
      return { ...v, serviceTarget: code, ...contactMemo.current[to] };
    });
  }

  const totalDurationMinutes = useMemo(
    () => sumServiceDuration(values.services, options.services),
    [values.services, options.services],
  );
  const totalDurationText = formatApproxDurationZh(totalDurationMinutes);
  const estimatedDurationLabel = useMemo(
    () => displayEstimatedDuration(values.services, options.services),
    [values.services, options.services],
  );

  const stepError = useMemo(() => {
    switch (step) {
      case 0:
        return values.services.length ? '' : '請至少選擇一項服務';
      case 1:
        return values.designer ? '' : '請選擇設計師';
      case 2: {
        for (let i = 0; i < values.preferredOptions.length; i++) {
          const opt = values.preferredOptions[i];
          const label = values.preferredOptions.length > 1 ? `希望日期${i === 0 ? '一' : '二'}` : '希望日期';
          if (!opt.date) return `請選擇${label}`;
          if (!opt.slots.length) return `${formatDateZh(opt.date)} 請至少選擇一個時段`;
        }
        return '';
      }
      case 3:
        if (!values.customerName.trim()) return '請填寫姓名';
        if (!/^09\d{8}$/.test(normalizePhone(values.phone))) return '手機號碼需為 09 開頭共 10 碼';
        return '';
      default:
        return '';
    }
  }, [step, values]);

  const labelOf = (list: ReadonlyArray<{ code: string; label: string }>, code: string | null) =>
    list.find((x) => x.code === code)?.label ?? '—';

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const back = () => setStep((s) => Math.max(s - 1, 0));

  // 「上午時段皆可」「下午時段皆可」：整組都已選時再按一次會取消整組
  const morning = slotsOfPeriod('morning', options.slots);
  const afternoon = slotsOfPeriod('afternoon', options.slots);
  const updateOption = (idx: number, updater: (opt: PreferredOptionValue) => PreferredOptionValue) =>
    setValues((v) => ({
      ...v,
      preferredOptions: v.preferredOptions.map((opt, i) => (i === idx ? updater(opt) : opt)),
    }));
  const hasAll = (idx: number, group: string[]) =>
    group.length > 0 && group.every((t) => values.preferredOptions[idx]?.slots.includes(t));
  const togglePeriod = (idx: number, group: string[]) =>
    updateOption(idx, (opt) => {
      const all = group.every((t) => opt.slots.includes(t));
      const picked = new Set(all ? opt.slots.filter((t) => !group.includes(t)) : [...opt.slots, ...group]);
      return { ...opt, slots: options.slots.filter((t) => picked.has(t)) };
    });

  return (
    <div className="pb-44">
      <ol className="mb-4 flex gap-1">
        {STEPS.map((name, i) => (
          <li
            key={name}
            className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-rose-700' : 'bg-gray-200'}`}
            aria-label={`${i + 1}. ${name}`}
          />
        ))}
      </ol>
      <h2 className="text-lg font-bold text-gray-900">
        {step + 1}/{STEPS.length} {STEPS[step]}
      </h2>

      {step === 0 && (
        <div className="mt-4 space-y-5">
          {options.serviceGroups.length === 0 && (
            <Notice kind="info">目前沒有可線上預約的服務項目，請來電 {options.store.phones[0]} 預約。</Notice>
          )}
          {options.serviceGroups.map((g) => (
            <div key={g.label}>
              <p className="mb-2 border-l-4 border-rose-700 pl-2 text-base font-bold leading-tight text-gray-900">{g.label}</p>
              <div className="flex flex-wrap gap-2">
                {g.services.map((s) => (
                  <Chip
                    key={s.code}
                    active={values.services.includes(s.code)}
                    onClick={() => setValues((v) => ({ ...v, services: toggle(v.services, s.code) }))}
                  >
                    {serviceChipLabel(s)}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
          {options.serviceGroups.length > 0 && <p className="text-xs text-gray-700">可複選，也可以跨大項選</p>}
        </div>
      )}

      {step === 1 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {options.designers.map((d) => (
            <Chip
              key={d.code}
              active={values.designer === d.code}
              onClick={() => setValues((v) => ({ ...v, designer: d.code }))}
            >
              {d.label}
            </Chip>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="mt-4 space-y-5">
          {values.preferredOptions.map((opt, idx) => {
            const otherDates = values.preferredOptions.filter((_, i) => i !== idx).map((o) => o.date).filter(Boolean);
            const title = values.preferredOptions.length > 1 ? `希望日期${idx === 0 ? '一' : '二'}` : '希望日期';
            return (
              <div key={idx} className="space-y-4 rounded-xl border border-gray-200 bg-white p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-900">{title}</p>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setValues((v) => ({ ...v, preferredOptions: v.preferredOptions.filter((_, i) => i !== idx) }))
                      }
                      className="text-xs font-medium text-gray-500 underline"
                    >
                      移除此日期
                    </button>
                  )}
                </div>
                <div>
                  <Calendar
                    dates={options.dates}
                    selected={opt.date ? [opt.date] : []}
                    disabledDates={otherDates}
                    onToggle={(d) => updateOption(idx, (o) => ({ ...o, date: o.date === d ? '' : d }))}
                  />
                  {opt.date && <p className="mt-2 text-sm text-gray-700">已選：{formatDateZh(opt.date)}</p>}
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium text-gray-700">
                    {opt.date ? `${formatDateZh(opt.date)} 希望時段` : '希望時段'}
                  </p>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <Chip active={hasAll(idx, morning)} onClick={() => togglePeriod(idx, morning)}>
                      上午時段皆可
                    </Chip>
                    <Chip active={hasAll(idx, afternoon)} onClick={() => togglePeriod(idx, afternoon)}>
                      下午時段皆可
                    </Chip>
                    <Chip active={false} onClick={() => updateOption(idx, (o) => ({ ...o, slots: [...options.slots] }))}>
                      全選
                    </Chip>
                    <Chip active={false} onClick={() => updateOption(idx, (o) => ({ ...o, slots: [] }))}>
                      清除
                    </Chip>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {options.slots.map((t) => (
                      <Chip
                        key={t}
                        active={opt.slots.includes(t)}
                        onClick={() => updateOption(idx, (o) => ({ ...o, slots: toggle(o.slots, t) }))}
                      >
                        {t}
                      </Chip>
                    ))}
                  </div>
                  {opt.slots.length > 0 && (
                    <p className="mt-2 text-sm text-gray-700">已選到店時間：{formatSlotStarts(opt.slots)}</p>
                  )}
                </div>
              </div>
            );
          })}
          {values.preferredOptions.length < 2 && (
            <SecondaryButton
              onClick={() => setValues((v) => ({ ...v, preferredOptions: [...v.preferredOptions, { date: '', slots: [] }] }))}
            >
              ＋ 新增第二個希望日期（選填）
            </SecondaryButton>
          )}
          <p className="text-xs text-gray-700">
            {`明天起三週內，週三、週四公休。最多可選兩個日期，每個日期可各自複選「準時到店」時間；店家會從中確認一個時間。上午＝${morning[0]}–${morning[morning.length - 1]}，下午＝${afternoon[0]} 起。`}
          </p>
        </div>
      )}

      {step === 3 && (
        <div className="mt-4 space-y-4">
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">服務對象</p>
            <div className="flex flex-wrap gap-2">
              {options.serviceTargets.map((t) => (
                <Chip key={t.code} active={values.serviceTarget === t.code} onClick={() => pickTarget(t.code)}>
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>
          <Field label="顧客姓名" hint={values.serviceTarget === 'self' ? '被服務者的姓名' : '請填寫家人／朋友（被服務者）的姓名'}>
            <input
              className={inputClass}
              value={values.customerName}
              maxLength={30}
              autoComplete="name"
              onChange={(e) => setValues((v) => ({ ...v, customerName: e.target.value }))}
            />
          </Field>
          <Field label="聯絡電話" hint="可聯繫到的手機號碼，店家確認時可能會聯繫">
            <input
              className={inputClass}
              value={values.phone}
              inputMode="tel"
              autoComplete="tel"
              placeholder="09xxxxxxxx"
              onChange={(e) => setValues((v) => ({ ...v, phone: e.target.value }))}
            />
          </Field>
          <Field label="備註（選填）" hint={`最多 200 字（${values.customerNote.length}/200）`}>
            <textarea
              className={inputClass}
              rows={3}
              maxLength={200}
              placeholder="有什麼特別需求，這邊可留言"
              value={values.customerNote}
              onChange={(e) => setValues((v) => ({ ...v, customerNote: e.target.value }))}
            />
          </Field>
        </div>
      )}

      {step === 4 && (
        <div className="mt-4 space-y-3 text-sm">
          <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {[
              ['服務', values.services.map((c) => labelOf(options.services, c)).join('、')],
              ['預估時間', totalDurationText ? `${totalDurationText}（實際依現場髮況為準）` : estimatedDurationLabel],
              ['設計師', labelOf(options.designers, values.designer)],
              ['希望時間', formatPreferredOptions(values.preferredOptions)],
              ['服務對象', labelOf(options.serviceTargets, values.serviceTarget)],
              ['顧客姓名', values.customerName],
              ['聯絡電話', values.phone],
              ...(values.customerNote.trim() ? [['備註', values.customerNote.trim()]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3 px-3 py-2">
                <dt className="w-20 shrink-0 text-gray-700">{k}</dt>
                <dd className="flex-1">{v}</dd>
              </div>
            ))}
          </dl>
          <label className="flex items-start gap-2 text-xs text-gray-700">
            <input type="checkbox" className="mt-0.5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              我同意 {options.store.name} 為了預約聯繫蒐集上述姓名與電話，資料保存至最後一次預約後一年。
            </span>
          </label>
          <Notice kind="info">送出後會在聊天室顯示預約摘要，店家確認後再以 LINE 通知您。</Notice>
          {error && <Notice kind="error">{error}</Notice>}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white p-4">
        <div className="mx-auto max-w-md">
          <div
            className={`mb-2.5 rounded-lg border px-3 py-2 text-xs ${
              totalDurationText ? 'border-rose-200 bg-rose-50 text-gray-800' : 'border-gray-200 bg-gray-50 text-gray-700'
            }`}
          >
            <p className="text-sm font-semibold text-gray-900">
              預估總時間：
              <span className={totalDurationText ? 'text-rose-800' : 'font-normal text-gray-600'}>
                {estimatedDurationLabel}
              </span>
            </p>
            <p className="mt-0.5 text-gray-700">參考時間，實際依現場髮況為準</p>
          </div>
          <div className="flex gap-3">
            {step > 0 && <SecondaryButton onClick={back}>上一步</SecondaryButton>}
            {step < STEPS.length - 1 ? (
              <PrimaryButton onClick={next} disabled={Boolean(stepError)}>
                {stepError || '下一步'}
              </PrimaryButton>
            ) : (
              <PrimaryButton onClick={() => onSubmit(values)} disabled={!agreed || submitting}>
                {submitting ? '送出中…' : '送出預約申請'}
              </PrimaryButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
