import { SERVICE_TARGETS, labelOf } from '@/config/salon';
import { formatDateListZh } from '@/lib/booking/dates';
import { formatSlotStarts } from '@/lib/booking/slots';
import { codeLabel, formatApproxDurationZh, sumServiceDuration, type Catalog } from '@/lib/catalog';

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
  serviceTarget: string;
  customerName: string;
  phone: string;
  customerNote?: string | null;
}

/** 摘要欄位，供文字訊息與 Flex 卡片共用 */
export function bookingSummaryRows(b: BookingSummaryInput, catalog: Catalog): Array<[string, string]> {
  const duration = serviceDurationText(b.services, catalog);
  const rows: Array<[string, string]> = [
    ['服務', serviceLabels(b.services, catalog)],
    ...(duration ? [['預估時間', `${duration}（實際依現場髮況為準）`] as [string, string]] : []),
    ['設計師', designerLabel(b.designer, catalog)],
    ['希望日期', formatDateListZh(b.preferredDates)],
    ['希望時段', formatSlotStarts(b.preferredSlots)],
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
