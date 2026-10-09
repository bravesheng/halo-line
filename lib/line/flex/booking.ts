import type { messagingApi } from '@line/bot-sdk';
import { STORE } from '@/config/salon';
import { formatDateZh } from '@/lib/booking/dates';
import { bookingSummaryRows, designerLabel, serviceLabels, type BookingSummaryInput } from '@/lib/booking/format';
import { COLORS, bubble, button, flex, kv, text } from '@/lib/line/flex/parts';

export interface ConfirmedInput {
  id: number;
  confirmedDate: string;
  confirmedStartTime: string;
  confirmedDesigner: string | null;
  services: readonly string[];
  customerName: string;
}

function rowsOf(b: BookingSummaryInput) {
  return bookingSummaryRows(b).map(([k, v]) => kv(k, v));
}

/** M2 預約摘要（Reply）／ M7 摘要補送（Push） */
export function buildSummaryFlex(b: BookingSummaryInput): messagingApi.FlexMessage {
  return flex(
    `已收到您的預約申請 #${b.id}，店家確認後會再通知您`,
    bubble({
      title: `預約申請 #${b.id}`,
      subtitle: STORE.name,
      status: { label: '待店家確認', color: COLORS.warn },
      rows: rowsOf(b),
      note: '店家會依您的希望日期與時段安排，確認後以 LINE 通知您。如需更改請來電 ' + STORE.phones[0],
    }),
  );
}

/** M3 店長通知（Push 店長） */
export function buildStoreNewBookingFlex(b: BookingSummaryInput, adminUrl: string): messagingApi.FlexMessage {
  const tel = `tel:${b.phone.replace(/[^0-9+]/g, '')}`;
  return flex(
    `新預約申請 #${b.id}：${b.customerName}，${serviceLabels(b.services)}`,
    bubble({
      title: `新預約申請 #${b.id}`,
      subtitle: '請在後台確認或提出替代時段',
      status: { label: '待處理', color: COLORS.warn },
      rows: rowsOf(b),
      footer: [
        button('處理這筆預約', { type: 'uri', label: '處理這筆預約', uri: adminUrl }),
        button('撥打電話', { type: 'uri', label: '撥打電話', uri: tel }, 'secondary'),
      ],
    }),
  );
}

/** M4 預約成功（店家確認 → Push；顧客點選替代時段 → Reply） */
export function buildConfirmedFlex(b: ConfirmedInput): messagingApi.FlexMessage {
  const when = `${formatDateZh(b.confirmedDate)} ${b.confirmedStartTime}`;
  return flex(
    `預約成功：${when} ${designerLabel(b.confirmedDesigner)}`,
    bubble({
      title: '預約成功',
      subtitle: `預約編號 #${b.id}`,
      status: { label: '已確認', color: COLORS.ok },
      rows: [
        kv('時間', when),
        kv('設計師', designerLabel(b.confirmedDesigner)),
        kv('服務', serviceLabels(b.services)),
        kv('姓名', b.customerName),
        kv('地址', STORE.address),
      ],
      note: STORE.notes.join('；'),
      footer: [button('查看地圖', { type: 'uri', label: '查看地圖', uri: STORE.mapUrl }, 'secondary')],
    }),
  );
}

/** M6 婉拒／取消通知 */
export function buildDeclinedFlex(opts: {
  id: number;
  kind: 'declined' | 'cancelled';
  reason?: string | null;
  rebookUrl: string;
}): messagingApi.FlexMessage {
  const title = opts.kind === 'declined' ? '很抱歉，這次無法為您安排' : '預約已取消';
  return flex(
    `${title}（#${opts.id}）`,
    bubble({
      title,
      subtitle: `預約編號 #${opts.id}`,
      status: { label: opts.kind === 'declined' ? '未能安排' : '已取消', color: COLORS.danger },
      rows: [
        text(opts.reason ? `店家說明：${opts.reason}` : '店家目前無法安排您希望的時段。'),
        text(`歡迎重新預約其他時段，或來電 ${STORE.phones[0]} 與我們聯繫。`, { color: COLORS.muted }),
      ],
      footer: [button('重新預約', { type: 'uri', label: '重新預約', uri: opts.rebookUrl })],
    }),
  );
}

/** M9 隔日提醒 */
export function buildReminderFlex(b: ConfirmedInput): messagingApi.FlexMessage {
  const when = `${formatDateZh(b.confirmedDate)} ${b.confirmedStartTime}`;
  return flex(
    `提醒：明天 ${when} 在 ${STORE.shortName} 有預約`,
    bubble({
      title: '明天有預約提醒',
      subtitle: STORE.name,
      rows: [
        kv('時間', when),
        kv('設計師', designerLabel(b.confirmedDesigner)),
        kv('服務', serviceLabels(b.services)),
        kv('地址', STORE.address),
      ],
      note: `如需更改請來電 ${STORE.phones[0]}`,
      footer: [button('查看地圖', { type: 'uri', label: '查看地圖', uri: STORE.mapUrl }, 'secondary')],
    }),
  );
}
