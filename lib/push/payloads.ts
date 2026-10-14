import { formatDateListZh, formatDateZh } from '@/lib/booking/dates';
import { designerLabel, serviceLabels } from '@/lib/booking/format';
import type { Catalog } from '@/lib/catalog';

/** 送到 service worker 的通知內容 */
export interface StaffPushPayload {
  title: string;
  body: string;
  /** 點通知後開啟的路徑（相對於站台） */
  url: string;
  /** 相同 tag 的通知會互相取代 */
  tag?: string;
}

interface BookingLike {
  id: number;
  customerName: string;
  phone: string;
  services: readonly string[];
  designer: string | null;
  preferredDates: readonly string[];
  confirmedDate: string | null;
  confirmedStartTime: string | null;
  confirmedDesigner: string | null;
}

const url = (id: number) => `/admin/bookings/${id}`;

export function newBookingPayload(b: BookingLike, catalog: Catalog): StaffPushPayload {
  return {
    title: `新預約申請 #${b.id}`,
    body: `${b.customerName}・${serviceLabels(b.services, catalog)}・${formatDateListZh(b.preferredDates, 3)}・${designerLabel(b.designer, catalog)}`,
    url: url(b.id),
    tag: `booking-${b.id}`,
  };
}

export function customerPickedPayload(b: BookingLike, catalog: Catalog): StaffPushPayload {
  const when = b.confirmedDate ? `${formatDateZh(b.confirmedDate)} ${b.confirmedStartTime ?? ''}` : '';
  return {
    title: `顧客已確認替代時段 #${b.id}`,
    body: `${b.customerName}：${when} ${designerLabel(b.confirmedDesigner, catalog)}`,
    url: url(b.id),
    tag: `booking-${b.id}`,
  };
}

export function customerRejectedPayload(b: BookingLike): StaffPushPayload {
  return {
    title: `顧客表示時段都不方便 #${b.id}`,
    body: `${b.customerName}（${b.phone}）希望 ${formatDateListZh(b.preferredDates, 3)}，請再安排或來電聯繫`,
    url: url(b.id),
    tag: `booking-${b.id}`,
  };
}

export function customerCancelledPayload(b: BookingLike, catalog: Catalog): StaffPushPayload {
  const when = b.confirmedDate ? `原定 ${formatDateZh(b.confirmedDate)} ${b.confirmedStartTime ?? ''}` : '尚未確認時間';
  return {
    title: `顧客取消了預約 #${b.id}`,
    body: `${b.customerName}・${serviceLabels(b.services, catalog)}・${when}`,
    url: url(b.id),
    tag: `booking-${b.id}`,
  };
}

export function proposalExpiredPayload(b: BookingLike): StaffPushPayload {
  return {
    title: `顧客逾期未回覆替代時段 #${b.id}`,
    body: `${b.customerName}（${b.phone}）未在期限內選擇時段，請再安排或來電聯繫`,
    url: url(b.id),
    tag: `booking-${b.id}`,
  };
}

export function testPayload(name: string): StaffPushPayload {
  return { title: '測試通知', body: `${name}，後台通知已設定成功。`, url: '/admin', tag: 'test' };
}
