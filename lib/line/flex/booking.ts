import type { messagingApi } from '@line/bot-sdk';
import { STORE } from '@/config/salon';
import { formatDateZh } from '@/lib/booking/dates';
import { bookingSummaryRows, designerLabel, serviceLabels, type BookingSummaryInput } from '@/lib/booking/format';
import { encodePostback } from '@/lib/booking/postback';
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
      footer: [
        button('取消申請', { type: 'postback', label: '取消申請', data: encodePostback({ a: 'cancel', b: b.id }), displayText: `我想取消預約 #${b.id}` }, 'secondary'),
      ],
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
      footer: [
        button('查看地圖', { type: 'uri', label: '查看地圖', uri: STORE.mapUrl }, 'secondary'),
        button('取消預約', { type: 'postback', label: '取消預約', data: encodePostback({ a: 'cancel', b: b.id }), displayText: `我想取消預約 #${b.id}` }, 'link'),
      ],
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

export interface ProposalOption {
  seq: number;
  date: string;
  startTime: string;
  designer: string | null;
}

function optionLabel(o: ProposalOption): string {
  return `${formatDateZh(o.date)} ${o.startTime} ${designerLabel(o.designer)}`;
}

/** M5 替代時段：每個選項一顆 postback 按鈕，點一下即自動確認 */
export function buildProposalFlex(opts: {
  id: number;
  services: readonly string[];
  options: ProposalOption[];
  expiresAt: Date;
}): messagingApi.FlexMessage {
  const expires = opts.expiresAt.toLocaleString('zh-TW', {
    timeZone: 'Asia/Taipei',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const buttons: messagingApi.FlexComponent[] = opts.options.map((o) =>
    button(optionLabel(o), {
      type: 'postback',
      label: optionLabel(o).slice(0, 20),
      data: encodePostback({ a: 'pick', b: opts.id, p: o.seq }),
      displayText: `我選 ${optionLabel(o)}`,
    }),
  );
  buttons.push(
    button(
      '這些時段都不方便',
      {
        type: 'postback',
        label: '這些時段都不方便',
        data: encodePostback({ a: 'none', b: opts.id }),
        displayText: '這些時段我都不方便',
      },
      'secondary',
    ),
  );
  return flex(
    `店家為您的預約 #${opts.id} 提供了其他時段，請點選確認`,
    bubble({
      title: '很抱歉，您希望的時段已滿',
      subtitle: `預約申請 #${opts.id}・${serviceLabels(opts.services)}`,
      status: { label: '請選擇時段', color: COLORS.warn },
      rows: [text('店家為您保留了以下時段，點選其中一個即完成預約：')],
      note: `請於 ${expires} 前回覆，逾期店家會再與您聯繫。`,
      footer: buttons,
    }),
  );
}

/** 顧客按「取消」後的二次確認 */
export function buildCancelConfirmFlex(opts: { id: number; summary: string }): messagingApi.FlexMessage {
  return flex(
    `確定要取消預約 #${opts.id} 嗎？`,
    bubble({
      title: `確定要取消預約 #${opts.id}？`,
      rows: [text(opts.summary), text('取消後如需再預約，請重新填寫申請。', { color: COLORS.muted })],
      footer: [
        button('確定取消', {
          type: 'postback',
          label: '確定取消',
          data: encodePostback({ a: 'cancel_yes', b: opts.id }),
          displayText: `確定取消預約 #${opts.id}`,
        }),
        button('保留預約', { type: 'postback', label: '保留預約', data: encodePostback({ a: 'keep', b: opts.id }), displayText: '保留預約' }, 'secondary'),
      ],
    }),
  );
}

export interface MyBookingItem {
  id: number;
  status: string;
  services: readonly string[];
  designer: string | null;
  preferredDates: readonly string[];
  confirmedDate: string | null;
  confirmedStartTime: string | null;
  confirmedDesigner: string | null;
}

const STATUS_ZH: Record<string, { label: string; color: string }> = {
  submitted: { label: '待店家確認', color: COLORS.warn },
  proposed: { label: '請選擇替代時段', color: COLORS.warn },
  customer_rejected: { label: '等店家再安排', color: COLORS.warn },
  expired: { label: '等店家再安排', color: COLORS.warn },
  confirmed: { label: '已確認', color: COLORS.ok },
};

/** 「我的預約」：每筆一個 bubble，進行中的可取消 */
export function buildMyBookingsFlex(items: MyBookingItem[]): messagingApi.FlexMessage {
  const bubbles = items.slice(0, 10).map((b) => {
    const st = STATUS_ZH[b.status] ?? { label: b.status, color: COLORS.muted };
    const rows: messagingApi.FlexComponent[] = [kv('服務', serviceLabels(b.services))];
    if (b.status === 'confirmed' && b.confirmedDate) {
      rows.push(kv('時間', `${formatDateZh(b.confirmedDate)} ${b.confirmedStartTime ?? ''}`), kv('設計師', designerLabel(b.confirmedDesigner)));
    } else {
      rows.push(kv('希望日期', b.preferredDates.map((d) => formatDateZh(d)).slice(0, 3).join('、')), kv('設計師', designerLabel(b.designer)));
    }
    return bubble({
      title: `預約 #${b.id}`,
      status: st,
      rows,
      footer: [
        button('取消這筆預約', { type: 'postback', label: '取消這筆預約', data: encodePostback({ a: 'cancel', b: b.id }), displayText: `我想取消預約 #${b.id}` }, 'secondary'),
      ],
    });
  });
  return {
    type: 'flex',
    altText: `您目前有 ${items.length} 筆進行中的預約`,
    contents: bubbles.length === 1 ? bubbles[0] : { type: 'carousel', contents: bubbles },
  };
}

/** 顧客動作的店家通知（顧客已選時段／都不方便／取消） */
export function buildStoreEventFlex(opts: {
  id: number;
  title: string;
  detail: string;
  color: string;
  adminUrl: string;
}): messagingApi.FlexMessage {
  return flex(
    `${opts.title}（#${opts.id}）`,
    bubble({
      title: opts.title,
      subtitle: `預約 #${opts.id}`,
      status: { label: '顧客回覆', color: opts.color },
      rows: [text(opts.detail)],
      footer: [button('查看預約', { type: 'uri', label: '查看預約', uri: opts.adminUrl }, 'secondary')],
    }),
  );
}

/** M14 店家資訊（Rich Menu「店家資訊」或關鍵字） */
export function buildStoreInfoFlex(bookingLiffUrl: string): messagingApi.FlexMessage {
  const tel = `tel:${STORE.phones[0].replace(/[^0-9+]/g, '')}`;
  return flex(
    `${STORE.name}：${STORE.hoursText}，${STORE.address}`,
    bubble({
      title: STORE.name,
      subtitle: `LINE ${STORE.lineBasicId}`,
      rows: [kv('營業時間', STORE.hoursText), kv('地址', STORE.address), kv('電話', STORE.phones.join('、'))],
      note: STORE.notes.join('；'),
      footer: [
        button('線上預約', { type: 'uri', label: '線上預約', uri: bookingLiffUrl }),
        button('查看地圖', { type: 'uri', label: '查看地圖', uri: STORE.mapUrl }, 'secondary'),
        button('撥打電話', { type: 'uri', label: '撥打電話', uri: tel }, 'secondary'),
      ],
    }),
  );
}
