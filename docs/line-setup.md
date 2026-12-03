# LINE 後台設定清單（店家自行操作）

這些步驟需要用你管理官方帳號的 LINE Business ID 登入，所以由你操作；每一步後面標註要抄下來的值。全部做完約 10～15 分鐘。
抄下來的值直接填進專案根目錄的 `.env.local`（不要貼到聊天室），欄位名稱見文末。

> **協作開發者**：只需要做 B～E，建立你自己的一套開發用帳號與 channel（Provider 用你自己的即可，不必和正式帳號同一個）。Webhook URL 與 LIFF Endpoint 一個只能填一個網址，不要和別人共用。A、F、G 由專案擁有者處理，正式帳號的金鑰不會提供給協作者。

## A. 確認 Provider（最重要）

同一個 Provider 底下的所有 channel 才會共用同一個 userId。正式帳號、開發帳號、LINE Login 都必須放在同一個 Provider。

- [ ] A1. 開啟 LINE Developers Console：https://developers.line.biz/console/ ，用管理官方帳號的帳號登入。
- [ ] A2. 看看正式官方帳號「哈囉沙龍」是否已經有 Messaging API channel（Console 首頁會列出 Provider 與底下的 channel）。
  - 已有 → 記下它所在的 **Provider 名稱**，之後所有東西都建在這個 Provider 下。
  - 沒有 → 到 LINE Official Account Manager https://manager.line.biz/ → 選「哈囉沙龍」→ 右上「設定」→ 左側「Messaging API」→「啟用 Messaging API」→ 此時會要你選或建立 Provider（建議名稱：`HALO HAIR SALON`）→ 同意條款。

## B. 建立開發用官方帳號

- [ ] B1. 到 https://manager.line.biz/ → 「建立帳號」→ 帳號名稱 `哈囉沙龍 開發測試`，業種選美容美髮，其餘隨意（免費方案即可）。
- [ ] B2. 進入這個新帳號 → 設定 → Messaging API → 啟用 → Provider 選 **A2 的同一個 Provider**。
- [ ] B3. 設定 → 回應設定：
  - 聊天：開
  - Webhook：開（URL 之後填）
  - 自動回應訊息：關
  - 加入好友的歡迎訊息：關

## C. 開發用 Messaging API channel 的值

回到 Developers Console → Provider → 點開「哈囉沙龍 開發測試」的 Messaging API channel。

- [ ] C1. **Basic settings** 分頁：抄 `Channel secret` → `LINE_CHANNEL_SECRET`
- [ ] C2. 同分頁最下方「Your user ID」：這是你（登入者）的 LINE userId → `ADMIN_LINE_USER_IDS`（店長若不是你本人，之後再用別的方式取得）
- [ ] C3. **Messaging API** 分頁 → `Channel access token (long-lived)` → 「Issue」→ 抄 → `LINE_CHANNEL_ACCESS_TOKEN`
- [ ] C4. 同分頁 Webhook settings：等本機隧道或 Vercel 網址有了再填 `https://<網址>/api/line/webhook`，按「Verify」應顯示 Success，然後把「Use webhook」打開。
- [ ] C5. 同分頁「Webhook redelivery」：開（可選，建議開）。
- [ ] C6. 用手機 LINE 掃同分頁的 QR code，把開發用帳號加為好友。

## D. LINE Login channel 與兩個 LIFF app

- [ ] D1. Developers Console → 同一個 Provider → 「Create a new channel」→ 類型 **LINE Login**。
  - Channel name：`哈囉沙龍 預約`（使用者在授權畫面會看到）
  - App types：勾 **Web app**
  - 其餘必填欄位隨意填，建立。
- [ ] D2. **Basic settings** 分頁：抄 `Channel ID` → `LINE_LOGIN_CHANNEL_ID`
- [ ] D3. 同分頁「Linked LINE Official Account」→ Edit → 選「哈囉沙龍 開發測試」（開發期先連開發帳號，上線時改成正式帳號）。
- [ ] D4. **LIFF** 分頁 → 「Add」建立第一個 LIFF app：
  - LIFF app name：`預約表單`
  - Size：**Full**
  - Endpoint URL：`https://<開發網址>/liff/book`（網址還沒有的話先填 `https://example.com/liff/book`，之後改）
  - Scopes：勾 **profile**、**openid**、**chat_message.write**
  - Add friend option：**On (normal)**
  - 建立後抄 `LIFF ID` → `NEXT_PUBLIC_LIFF_ID_BOOK`
- [ ] D5. 再「Add」第二個 LIFF app：
  - 名稱：`店家後台`；Size：Full；Endpoint URL：`https://<開發網址>/admin`
  - Scopes：勾 **profile**、**openid**（不需要 chat_message.write）
  - 抄 `LIFF ID` → `NEXT_PUBLIC_LIFF_ID_ADMIN`
- [ ] D6. Basic settings 分頁最下方，把 channel 從 **Developing** 切成 **Published**（否則只有 channel 的 tester 能開 LIFF）。

## E. 開發網址（二選一）

LIFF 的 Endpoint URL 必須是固定的 HTTPS 網址，每次啟動都變的隧道網址會很麻煩。

- 建議：ngrok 免費方案可領一個固定網域（登入 https://dashboard.ngrok.com/ → Domains → 建立一個 `xxx.ngrok-free.app`），之後每次 `ngrok http --url=xxx.ngrok-free.app 3000` 都是同一個網址。
- 或：先把專案部署到 Vercel，用 `dev` 分支的固定網址當開發用 Endpoint，本機只用 `cloudflared tunnel --url http://localhost:3000` 測 Webhook。

網址確定後回去填 C4 的 Webhook URL 與 D4、D5 的 Endpoint URL。

## F. 正式帳號（上線前再做）

- [ ] F1. 正式帳號的 Messaging API channel 重做 C1～C6（值填到 Vercel 的 Production 環境變數）。
- [ ] F2. 正式帳號回應設定同 B3。
- [ ] F3. 另建一組正式用 LIFF app（或把 D4、D5 的 Endpoint 改成正式網址），Linked OA 改成正式帳號。
- [ ] F4. 用正式帳號的 token 跑 `npx tsx scripts/richmenu/deploy.ts` 建立圖文選單（見 README「Rich Menu」）。不需要在 Official Account Manager 手動建立。

## `.env.local` 欄位對照

```
LINE_CHANNEL_SECRET=          # C1
LINE_CHANNEL_ACCESS_TOKEN=    # C3
LINE_LOGIN_CHANNEL_ID=        # D2
NEXT_PUBLIC_LIFF_ID_BOOK=     # D4
NEXT_PUBLIC_LIFF_ID_ADMIN=    # D5
ADMIN_LINE_USER_IDS=          # C2（可登入後台，多人以逗號分隔）
APP_BASE_URL=                 # E 的開發網址，例如 https://xxx.ngrok-free.app
DATABASE_URL=                 # Prisma Postgres／Neon 的 pooled 連線字串（建 Vercel 專案時從 Marketplace 建立）
DIRECT_URL=                   # 同一個資料庫的 direct 連線字串（migration 用）
CRON_SECRET=                  # 任意長隨機字串
NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY=   # npx web-push generate-vapid-keys
WEB_PUSH_PRIVATE_KEY=
WEB_PUSH_SUBJECT=             # mailto:你的信箱
SESSION_SECRET=               # 任意長隨機字串
```

## G. 新增其他可登入後台的 LINE 帳號

1. 請對方先把官方帳號加為好友。
2. 請對方用手機開啟後台連結 `https://liff.line.me/<NEXT_PUBLIC_LIFF_ID_ADMIN>`，畫面會顯示「此 LINE 帳號沒有後台權限（userId: U…）」，把那串 userId 傳給你。
3. 把 userId 加進 Vercel 的 `ADMIN_LINE_USER_IDS`（逗號分隔），Redeploy 後即可登入。
4. 新預約等店家通知走網頁推播：請對方用 Safari 把後台加入主畫面並在「通知」頁開啟通知（見 README）。
