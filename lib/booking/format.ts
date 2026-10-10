import { DESIGNERS, DESIGNER_ANY_LABEL, SERVICES, SERVICE_TARGETS, labelOf } from '@/config/salon';
import { formatDateListZh } from '@/lib/booking/dates';
import { formatSlotStarts } from '@/lib/booking/slots';

export function serviceLabels(codes: readonly string[]): string {
  return codes.map((c) => labelOf(SERVICES, c, c)).join('、');
}

export function designerLabel(code: string | null | undefined): string {
  return code ? labelOf(DESIGNERS, code, code) : DESIGNER_ANY_LABEL;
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
}

/** 摘要欄位，供文字訊息與 Flex 卡片共用 */
export function bookingSummaryRows(b: BookingSummaryInput): Array<[string, string]> {
  return [
    ['服務', serviceLabels(b.services)],
    ['設計師', designerLabel(b.designer)],
    ['希望日期', formatDateListZh(b.preferredDates)],
    ['希望時段', formatSlotStarts(b.preferredSlots)],
    ['服務對象', targetLabel(b.serviceTarget)],
    ['顧客姓名', b.customerName],
    ['聯絡電話', b.phone],
  ];
}

export function bookingSummaryText(b: BookingSummaryInput): string {
  const rows = bookingSummaryRows(b)
    .map(([k, v]) => `${k}：${v}`)
    .join('\n');
  return `已收到您的預約申請 #${b.id}\n${rows}\n\n店家確認後會再通知您。`;
}
