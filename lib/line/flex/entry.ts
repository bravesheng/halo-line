import type { messagingApi } from '@line/bot-sdk';
import { STORE } from '@/config/salon';
import { COLORS } from '@/lib/line/flex/parts';

/** M1 預約入口卡片：線上預約按鈕，加上當天臨時預約改打電話的提示與撥號按鈕 */
export function buildEntryFlex(bookingLiffUrl: string): messagingApi.FlexMessage {
  const phone = STORE.phones[0];
  const tel = `tel:${phone.replace(/[^0-9+]/g, '')}`;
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
        {
          type: 'text',
          text: `今日臨時預約，請撥打電話預約 ${phone}`,
          size: 'sm',
          wrap: true,
          weight: 'bold',
          color: '#333333',
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: COLORS.brand,
          action: { type: 'uri', label: '立即預約', uri: bookingLiffUrl },
        },
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: { type: 'uri', label: '撥打電話', uri: tel },
        },
      ],
    },
  };
  return { type: 'flex', altText: `${STORE.shortName} 線上預約`, contents: bubble };
}
