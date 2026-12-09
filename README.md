# 哈囉沙龍 LINE 預約系統

顧客在 LINE 聊天室內填寫預約申請，店長收到通知後在後台確認，系統以 LINE 通知顧客結果並於前一天提醒。

- 規劃書：[docs/plan.md](docs/plan.md)
- LINE 後台設定步驟：[docs/line-setup.md](docs/line-setup.md)
- 協作流程（分支、PR、migration、金鑰規範）：[CONTRIBUTING.md](CONTRIBUTING.md)

## 技術棧

Next.js 16（App Router）、TypeScript、Tailwind CSS、Prisma 7 + PostgreSQL（Prisma Postgres 或 Neon）、`@line/bot-sdk`、`@line/liff`，部署於 Vercel。

> 這版 Next.js 與舊版有不相容的改動，寫程式前先看 `node_modules/next/dist/docs/` 的對應說明（見 [AGENTS.md](AGENTS.md)）。

## 本機開發

需要：Node.js 22.13 以上的 22、24 LTS 或 26（Vercel 與 CI 用 24；Vitest 不支援 23、25）、Docker（本機 PostgreSQL）；要在手機 LINE 裡實測時再加 [ngrok](https://ngrok.com/)。

### 1. 只改程式、跑測試（不需要 LINE 帳號）

```bash
cp .env.example .env.local        # 值先留空即可，測試會補假值
docker compose up -d              # 本機 PostgreSQL（帳密 halo/halo，只在本機）
npm install
npm run db:deploy                 # 套用 prisma/migrations 建立資料表
npm test                          # 有些測試會連本機資料庫，要先啟動上面的 docker
npm run lint && npm run typecheck
```

### 2. 在 LINE 裡實際操作

每位開發者各自建立一套「開發用」官方帳號、Messaging API channel、LINE Login channel 與兩個 LIFF app（[docs/line-setup.md](docs/line-setup.md) 的 B～E；Provider 用自己的即可）。一個 channel 只能填一個 Webhook URL、一個 LIFF app 只能填一個 Endpoint，多人共用會互相覆蓋。

```bash
npm run dev
ngrok http --url=xxx.ngrok-free.app 3000   # 另開終端機；網址填到自己 channel 的 Webhook URL 與 LIFF Endpoint
```

把自己 channel 的值填進 `.env.local`，`APP_BASE_URL` 填自己的 ngrok 網域，`ADMIN_LINE_USER_IDS` 填自己的 LINE userId（C2）就能登入後台。

## 環境變數

範本見 [.env.example](.env.example)，驗證邏輯在 [lib/env.ts](lib/env.ts)。本機放 `.env.local`，正式與預覽環境放在 Vercel 專案的 Environment Variables（由專案擁有者維護）。

| 變數 | 用途 | 機密 |
|---|---|---|
| `LINE_CHANNEL_SECRET` | Webhook 簽章驗證 | ✅ |
| `LINE_CHANNEL_ACCESS_TOKEN` | 呼叫 Messaging API（推播、回覆、Rich Menu） | ✅ |
| `LINE_LOGIN_CHANNEL_ID` | 驗證 LIFF 的 ID Token | |
| `NEXT_PUBLIC_LIFF_ID_BOOK`、`NEXT_PUBLIC_LIFF_ID_ADMIN` | 預約表單與後台的 LIFF ID | |
| `ADMIN_LINE_USER_IDS` | 擁有者的 LINE userId（逗號分隔）；店員從後台「人員」頁加入 | |
| `APP_BASE_URL` | 對外網址 | |
| `DATABASE_URL`、`DIRECT_URL`（或 `POSTGRES_URL`） | PostgreSQL 連線字串；正式環境的含密碼 | ✅ |
| `CRON_SECRET` | 保護 `/api/jobs/daily` | ✅ |
| `SESSION_SECRET` | 後台 session cookie 簽章 | ✅ |
| `NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY`、`WEB_PUSH_SUBJECT` | Web Push 公鑰與聯絡方式 | |
| `WEB_PUSH_PRIVATE_KEY` | Web Push 私鑰 | ✅ |
| `DEV_LIFF_USER_ID` | 本機測試身分（見下方），只在非 production 生效 | |
| `MIGRATE_ON_PREVIEW` | 只在 Vercel Preview 使用：設 `1` 時預覽建置也套用 migration（Preview 有獨立資料庫後才設） | |

`NEXT_PUBLIC_` 開頭的值會打包進瀏覽器端程式，不可放機密。新增環境變數時要同時改 `.env.example`、`lib/env.ts` 與上表，並請擁有者到 Vercel 補上。

## 指令

| 指令 | 說明 |
|---|---|
| `npm run dev` | 開發伺服器 |
| `npm run build` | 產生 Prisma client、套用 migration（`scripts/migrate-deploy.mjs`，Preview 略過）並建置；Vercel 也跑這個指令 |
| `npm test` | 單元測試（Vitest） |
| `npm run typecheck` | TypeScript 檢查 |
| `npm run lint` | ESLint |
| `npm run db:migrate -- --name <名稱>` | 改了 `schema.prisma` 後建立並套用 migration（只對本機資料庫） |
| `npm run db:deploy` | 套用既有 migration，不產生新的（本機初次建立資料表） |
| `npm run db:studio` | Prisma Studio |

## 專案結構

```
app/
  liff/book/          顧客預約表單（LIFF）
  admin/              店家後台
  api/line/webhook/   LINE Webhook
  api/liff/           顧客 API
  api/jobs/daily/     每日排程（Vercel Cron，18:00 台北）
config/salon.ts       店家資訊、服務對象、時段、公休（服務項目與設計師存資料庫，由後台「設定」頁維護）
lib/line/             Messaging API client、訊息發送與紀錄、Flex 卡片、ID Token 驗證、Webhook 事件處理
lib/booking/          日期、時段、關鍵字、postback、摘要格式
lib/jobs/             排程工作
prisma/               資料模型與 migration
docs/                 規劃書與設定清單
```

## 本機測試用身分

在 `.env.development.local`（已被 git 忽略）加入 `DEV_LIFF_USER_ID=U…`，之後對顧客 API 送 `Authorization: Bearer dev` 即可略過 LINE 的 ID Token 驗證。只在 `NODE_ENV` 不是 production 時生效。

## Rich Menu

圖文選單由程式建立（`scripts/richmenu/`）：`menu.svg` 是來源，`menu.jpg` 是上傳用的 2500×843 圖片，`deploy.ts` 會刪除同名舊選單、建立新選單、上傳圖片並設為所有使用者的預設選單。三格都是送出文字訊息（線上預約送「預約」、我的預約、店家資訊），由 Webhook 回覆對應卡片。

```bash
npx tsx scripts/richmenu/deploy.ts
```

預設讀 `.env.local`（開發用帳號）。正式帳號改用該帳號的 Channel access token（LINE Developers Console → Messaging API channel → Channel access token）：

```bash
LINE_CHANNEL_ACCESS_TOKEN=<正式 token> npx tsx scripts/richmenu/deploy.ts
```

選單的三格都只是送出文字訊息，所以不需要 LIFF ID。選單內容（動作）有改時要重跑一次才會生效；顧客端可能要關掉聊天室再開才會看到新選單。

改圖時編輯 `menu.svg`，用瀏覽器畫到 2500×843 的 canvas 輸出 JPEG（檔案需小於 1 MB），覆蓋 `menu.jpg` 後重跑指令。

## 店家通知（Web Push）

店家端的通知（新預約、顧客回覆、取消、逾期）走網頁推播，不使用 LINE 額度；顧客端仍是 LINE 推播。

- 金鑰：`npx web-push generate-vapid-keys`，填入 `NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY`、`WEB_PUSH_PRIVATE_KEY`、`WEB_PUSH_SUBJECT`（mailto: 或 https 網址）。
- 後台 `/admin/notify`：每台裝置各自「開啟通知」，可送測試通知；訂閱存在 `push_subscriptions`，送達失敗 404／410 會自動移除。
- iPhone：用 Safari 開後台 → 分享 → 加入主畫面 → 從主畫面開啟再按「開啟通知」（LINE 內嵌瀏覽器不支援）。電腦用 Chrome／Edge 直接開啟即可。

## 部署

Vercel 專案連結這個 repo：

- `main` 分支 → 正式環境（https://halo-line.vercel.app）。建置時 `scripts/migrate-deploy.mjs` 會跑 `prisma migrate deploy`，**合併進 `main` 就會把新的 migration 套用到正式資料庫**。
- 其他分支與 PR → **不建置預覽**（Vercel 專案設定已停用預覽部署）。原因：Preview 環境目前與正式環境共用同一個資料庫，也帶有 LINE 金鑰；repo 公開後，任何分支的程式碼都不應在帶正式金鑰的環境執行。
- 日後 Preview 改接獨立資料庫與開發用 LINE channel 後，可在 Vercel 重新開啟預覽部署，並在 Preview 環境設 `MIGRATE_ON_PREVIEW=1` 讓預覽建置也套用 migration（`scripts/migrate-deploy.mjs` 預設會在預覽略過 migration）。
- 每日排程設定在 `vercel.json`（Hobby 方案每天一次）。

`main` 有分支保護：只能透過 PR 合併，CI（`lint / typecheck / test`、`secret scan (gitleaks)`）必須通過，合併方式只開放 merge commit。CI 通過後協作者可以自行合併或使用自動合併（見 [CONTRIBUTING.md](CONTRIBUTING.md)）。

## 部署後檢查

- 後台標題下方顯示版本：commit 前 7 碼與建置時間（台北），由 `next.config.ts` 在建置時寫入；用來確認部署是否已更新。
- `GET /api/health`：回傳版本、資料庫主機名稱、已套用的 migration 數與延遲，不含任何密鑰。
- `GET /api/line/webhook`：Webhook 存活檢查。

## 進度

- [x] Phase 0：平台設定清單、專案骨架、資料模型、Webhook 簽章驗證、入口卡片、每日排程框架
- [x] 後台人員管理：擁有者（`ADMIN_LINE_USER_IDS`）可在「人員」頁加入店員與設定通知
- [x] Phase 1：LIFF 多步驟預約表單、摘要 Flex、店長通知卡片、後台（LINE 登入、待處理／近期清單、確認／婉拒／取消）、結果通知、提醒卡片
- [x] Phase 2：替代時段與自動確認、顧客自助取消、我的預約、逾期通知
- [x] 店家通知改為 Web Push（PWA）：後台可加入主畫面、每台裝置訂閱、測試通知
- [x] Rich Menu：線上預約／我的預約／店家資訊三格，以程式部署
- [x] 後台代客建立預約：從最近互動的顧客中挑人（可搜尋名稱／電話），直接建立為已確認並以 LINE 通知；只限已加好友的顧客。顧客傳任何訊息、點卡片按鈕或打開表單就會建檔，不必先預約過
- [x] 服務項目與設計師改存資料庫：後台「設定」頁可新增、改名、排序、停用（測試期間 `CATALOG_EDIT_BY_STAFF` 開啟，所有後台人員都可改）；停用的項目不再出現在表單，舊預約仍顯示原名稱
- [x] 服務改為「大項＋細項」：表單依大項分組、可跨大項複選；原本五項服務轉成大項，細項由店家在「設定」頁新增、改名、排序、停用、搬到別的大項；沒被預約用過的大項（已清空）、細項、設計師可刪除
- [x] Rich Menu「線上預約」改為送「預約」關鍵字回入口卡片（含「撥打電話」按鈕），不直接開網頁；需重跑 Rich Menu 部署指令
- [x] 預約表單調整：服務對象與聯絡資料合併、希望日期與時段合併（共五步）；選家人／朋友時姓名電話不預填；希望時段加「上午時段皆可」「下午時段皆可」（13:00 起算下午）；希望日期改為只能選一天
- [x] 預約表單加「備註（選填）」：顧客可留特殊需求，顯示在摘要卡片與後台詳情
- [x] 可讀性：全站固定亮色主題（裝置深色模式不再把白底卡片上的文字變淺），次要文字加深、輸入框提示文字與邊框加深
- [x] 服務參考時間加總：後台「設定」頁可為每個細項填寫參考分鐘數（選填）；顧客表單細項按鈕顯示單項時間、點選時即時加總預估總時間，並同步顯示於確認頁、店家後台與 LINE 預約卡片
