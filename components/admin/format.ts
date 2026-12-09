import { formatDateListZh, formatDateZh } from '@/lib/booking/dates';
import {
  designerLabel,
  formatPreferredOptions,
  parsePreferredOptions,
  serviceDurationText,
  serviceLabels,
  targetLabel,
} from '@/lib/booking/format';
import { formatSlotStarts } from '@/lib/booking/slots';
import type { Catalog } from '@/lib/catalog';

export const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  submitted: { label: '待處理', cls: 'bg-amber-100 text-amber-800' },
  proposed: { label: '等待顧客回覆', cls: 'bg-blue-100 text-blue-800' },
  confirmed: { label: '已確認', cls: 'bg-green-100 text-green-800' },
  customer_rejected: { label: '顧客都不方便', cls: 'bg-amber-100 text-amber-800' },
  expired: { label: '顧客逾期未回', cls: 'bg-amber-100 text-amber-800' },
  declined: { label: '已婉拒', cls: 'bg-gray-200 text-gray-700' },
  cancelled: { label: '已取消', cls: 'bg-gray-200 text-gray-700' },
};

export interface BookingLike {
  id: number;
  status: string;
  customerName: string;
  phone: string;
  serviceTarget: string;
  services: string[];
  designer: string | null;
  preferredDates: string[];
  preferredSlots: string[];
  preferredOptions?: unknown;
  confirmedDate: string | null;
  confirmedStartTime: string | null;
  confirmedDesigner: string | null;
  storeNote: string | null;
  customerNote?: string | null;
  declineReason: string | null;
  createdAt: string;
  customer?: { displayName: string | null };
}

export function requestRows(b: BookingLike, catalog: Catalog): Array<[string, string]> {
  const duration = serviceDurationText(b.services, catalog);
  const paired = parsePreferredOptions(b.preferredOptions);
  const preferredRows: Array<[string, string]> = paired
    ? [['希望時間', formatPreferredOptions(paired)]]
    : [
        ['希望日期', formatDateListZh(b.preferredDates, 21)],
        ['希望時段', formatSlotStarts(b.preferredSlots)],
      ];
  const rows: Array<[string, string]> = [
    ['服務', serviceLabels(b.services, catalog)],
    ...(duration ? [['預估時間', duration] as [string, string]] : []),
    ['設計師', designerLabel(b.designer, catalog)],
    ...preferredRows,
    ['服務對象', targetLabel(b.serviceTarget)],
    ['顧客姓名', b.customerName + (b.customer?.displayName ? `（LINE：${b.customer.displayName}）` : '')],
    ['聯絡電話', b.phone],
  ];
  if (b.customerNote) rows.push(['顧客備註', b.customerNote]);
  return rows;
}

export function confirmedText(b: BookingLike, catalog: Catalog): string {
  if (!b.confirmedDate) return '';
  return `${formatDateZh(b.confirmedDate)} ${b.confirmedStartTime ?? ''} ${designerLabel(b.confirmedDesigner, catalog)}`;
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return '剛剛';
  if (m < 60) return `${m} 分鐘前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小時前`;
  return `${Math.floor(h / 24)} 天前`;
}
