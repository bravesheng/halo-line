import { SERVICE_TARGETS, labelOf } from '@/config/salon';
import { formatDateListZh, formatDateZh } from '@/lib/booking/dates';
import { formatSlotStarts } from '@/lib/booking/slots';
import { codeLabel, formatApproxDurationZh, sumServiceDuration, type Catalog } from '@/lib/catalog';

export interface PreferredOptionLike {
  date: string;
  slots: readonly string[];
}

/**
 * 從 DB Json 欄位或表單資料讀取「日期＋時段」配對；
 * 改版前的舊資料沒有 preferredOptions 時回傳 null，讓呼叫端退回舊欄位。
 */
export function parsePreferredOptions(raw: unknown): PreferredOptionLike[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: PreferredOptionLike[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const rec = item as { date?: unknown; slots?: unknown };
    if (typeof rec.date !== 'string' || !Array.isArray(rec.slots)) return null;
    const slots = rec.slots.filter((s): s is string => typeof s === 'string');
    if (!rec.date || slots.length === 0) return null;
    out.push({ date: rec.date, slots });
  }
  return out;
}

/** 例：「12/12（六）13:00、13:30；12/13（日）10:30」 */
export function formatPreferredOptions(options: readonly PreferredOptionLike[]): string {
  return options
    .filter((o) => o.date && o.slots.length > 0)
    .map((o) => `${formatDateZh(o.date)} ${formatSlotStarts(o.slots)}`)
    .join('；');
}

/** 服務名稱（以「、」相接）；清單由 lib/admin/catalog 的 loadCatalog() 取得 */
export function serviceLabels(codes: readonly string[], catalog: Catalog): string {
  return codes.map((c) => codeLabel(catalog.services, c)).join('、');
}

/** 所選服務的預估總時間（例如「約 1 小時 30 分鐘」）；都沒有設定參考時間時回空字串 */
export function serviceDurationText(codes: readonly string[], catalog: Catalog): string {
  return formatApproxDurationZh(sumServiceDuration(codes, catalog.services));
}

/** 設計師為必選；只有改版前的舊預約可能沒有，顯示「—」 */
export function designerLabel(code: string | null | undefined, catalog: Catalog): string {
  return code ? codeLabel(catalog.designers, code) : '—';
}

export function targetLabel(code: string): string {
  return labelOf(SERVICE_TARGETS, code, code);
}

export interface BookingSummaryInput {
  id: number;
  services: readonly string[];
  designer: string | null;
  preferredDates: readonly string[];
  preferredSlots: readonly string[];
  preferredOptions?: unknown;
  serviceTarget: string;
  customerName: string;
  phone: string;
  customerNote?: string | null;
}

/** 摘要欄位，供文字訊息與 Flex 卡片共用 */
export function bookingSummaryRows(b: BookingSummaryInput, catalog: Catalog): Array<[string, string]> {
  const duration = serviceDurationText(b.services, catalog);
  const paired = parsePreferredOptions(b.preferredOptions);
  const preferredRows: Array<[string, string]> = paired
    ? [['希望時間', formatPreferredOptions(paired)]]
    : [
        ['希望日期', formatDateListZh(b.preferredDates)],
        ['希望時段', formatSlotStarts(b.preferredSlots)],
      ];
  const rows: Array<[string, string]> = [
    ['服務', serviceLabels(b.services, catalog)],
    ...(duration ? [['預估時間', `${duration}（實際依現場髮況為準）`] as [string, string]] : []),
    ['設計師', designerLabel(b.designer, catalog)],
    ...preferredRows,
    ['服務對象', targetLabel(b.serviceTarget)],
    ['顧客姓名', b.customerName],
    ['聯絡電話', b.phone],
  ];
  if (b.customerNote) rows.push(['備註', b.customerNote]);
  return rows;
}

export function bookingSummaryText(b: BookingSummaryInput, catalog: Catalog): string {
  const rows = bookingSummaryRows(b, catalog)
    .map(([k, v]) => `${k}：${v}`)
    .join('\n');
  return `已收到您的預約申請 #${b.id}\n${rows}\n\n店家確認後會再通知您。`;
}
