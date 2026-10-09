import type { messagingApi } from '@line/bot-sdk';
import { STORE } from '@/config/salon';
import { COLORS } from '@/lib/line/flex/parts';

/** M1 預約入口卡片 */
export function buildEntryFlex(bookingLiffUrl: string): messagingApi.FlexMessage {
  const bubble: messagingApi.FlexBubble = {
    type: 'bubble',
    ...(STORE.heroImageUrl
      ? {
          hero: {
            type: 'image',
            url: STORE.heroImageUrl,
            size: 'full',
            aspectRatio: '20:13',
            aspectMode: 'cover',
          },
        }
      : {}),
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      contents: [
        { type: 'text', text: STORE.name, weight: 'bold', size: 'lg', wrap: true },
        { type: 'text', text: '線上預約', size: 'sm', color: '#888888' },
        { type: 'text', text: `營業時間 ${STORE.hoursText}`, size: 'sm', wrap: true },
        {
          type: 'text',
          text: '請點下方按鈕填寫預約資料，店家確認後會再通知您。',
          size: 'sm',
          wrap: true,
          color: '#555555',
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: COLORS.brand,
          action: { type: 'uri', label: '立即預約', uri: bookingLiffUrl },
        },
      ],
    },
  };
  return { type: 'flex', altText: `${STORE.shortName} 線上預約`, contents: bubble };
}
