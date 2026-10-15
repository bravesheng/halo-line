/**
 * 建立／更新官方帳號的 Rich Menu（三格：線上預約、我的預約、店家資訊）。
 * 三格都是送出一句文字訊息，由 Webhook 回覆對應卡片：
 * 「線上預約」送「預約」→ M1 入口卡片（有「立即預約」與「撥打電話」按鈕），不直接開網頁。
 *
 *   npx tsx scripts/richmenu/deploy.ts            # 使用 .env.local（開發用帳號）
 *   LINE_CHANNEL_ACCESS_TOKEN=... NEXT_PUBLIC_LIFF_ID_BOOK=... npx tsx scripts/richmenu/deploy.ts   # 正式帳號
 *
 * 同名（RICH_MENU_NAME）的舊選單會先刪除，再建立新的並設為所有使用者的預設選單。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { messagingApi } from '@line/bot-sdk';

loadEnv({ path: ['.env.local', '.env'] });

const RICH_MENU_NAME = 'halo-main-v1';
const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const liffId = process.env.NEXT_PUBLIC_LIFF_ID_BOOK;
if (!token || !liffId) {
  console.error('缺少 LINE_CHANNEL_ACCESS_TOKEN 或 NEXT_PUBLIC_LIFF_ID_BOOK');
  process.exit(1);
}

const client = new messagingApi.MessagingApiClient({ channelAccessToken: token });
const blob = new messagingApi.MessagingApiBlobClient({ channelAccessToken: token });

const menu: messagingApi.RichMenuRequest = {
  size: { width: 2500, height: 843 },
  selected: true,
  name: RICH_MENU_NAME,
  chatBarText: '預約選單',
  areas: [
    {
      bounds: { x: 0, y: 0, width: 833, height: 843 },
      action: { type: 'message', label: '線上預約', text: '預約' },
    },
    {
      bounds: { x: 833, y: 0, width: 834, height: 843 },
      action: { type: 'message', label: '我的預約', text: '我的預約' },
    },
    {
      bounds: { x: 1667, y: 0, width: 833, height: 843 },
      action: { type: 'message', label: '店家資訊', text: '店家資訊' },
    },
  ],
};

async function main() {
  const existing = await client.getRichMenuList();
  for (const m of existing.richmenus) {
    if (m.name === RICH_MENU_NAME) {
      await client.deleteRichMenu(m.richMenuId);
      console.log('已刪除舊選單', m.richMenuId);
    }
  }
  const { richMenuId } = await client.createRichMenu(menu);
  console.log('已建立選單', richMenuId);

  const image = readFileSync(resolve(__dirname, 'menu.jpg'));
  await blob.setRichMenuImage(richMenuId, new Blob([image], { type: 'image/jpeg' }));
  console.log('已上傳圖片', `${(image.length / 1024).toFixed(0)} KB`);

  await client.setDefaultRichMenu(richMenuId);
  console.log('已設為預設選單');
}

main().catch((e) => {
  console.error('失敗', e?.body ?? e);
  process.exit(1);
});
