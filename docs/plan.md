# 髮廊 LINE 官方帳號預約整合｜系統規劃書

- 版本：v0.3（2026-10-09）
- 狀態：**規劃定案，進入 Phase 0**。LINE 後台設定由店家依 `docs/line-setup.md` 操作。
- 文中標示「✔ 已查證」的技術限制，皆已對照 LINE Developers 或 Vercel 官方文件（連結見附錄）。

## 0. 決策紀錄

| 日期 | 決定 |
|---|---|
| 2026-10-09 | LIFF 表單七個欄位定案（見第 7 節） |
| 2026-10-09 | 通知一位店長的個人 LINE；店長從通知卡片點進後台回覆顧客 |
| 2026-10-09 | 全新後台，範圍僅：LINE 預約收單、確認／回覆、隔日提醒。店家其他既有後台不串接 |
| 2026-10-09 | Next.js ＋ PostgreSQL，部署 Vercel Hobby（條款疑慮見第 14 節） |
| 2026-10-09 | 官方帳號已存在、免費方案（輕用量）、無既有設定需保留 |
| 2026-10-09 | 固定週三、週四公休 |
| 2026-10-09 | 接受 Vercel Hobby 條款風險，先完成程式；正式商用時再評估付費方案 |
| 2026-10-09 | 開發用官方帳號與 channel 由店家自行在 LINE 後台建立，步驟見 `docs/line-setup.md` |
| 2026-10-09 | 品牌與店家資訊確認（見 0.1） |
| 2026-10-10 | 希望時段改為只顯示開始時間（不合併成區間），表單加註請準時到店 |
| 2026-10-10 | 移除 LINE 店家推播程式（M3、M11 卡片、`NOTIFY_LINE_USER_IDS`、`storeViaLine` 開關），店家通知只剩 Web Push |
| 2026-10-10 | **店家通知改為 Web Push（PWA）**：店家端不再 LINE 推播，後台可加入主畫面，`/admin/notify` 管理每台裝置的訂閱；顧客端 LINE 推播不變。每筆預約的 LINE 額度降為顧客端的 1～3 則 |
| 2026-10-10 | Phase 2 手機驗收通過。Rich Menu 以 Messaging API 建立（2500×843 三格：線上預約直接開 LIFF、我的預約、店家資訊），已設為開發用帳號預設選單；新增 M14 店家資訊卡片 |
| 2026-10-10 | **Phase 2 完成（待部署驗收）**：店家提出 1～3 組替代時段（M5）、顧客點選即自動確認（postback → 免費 Reply M4）、顧客「都不方便」、顧客兩段式自助取消、「我的預約」查詢、逾期提案通知店家；32 項測試通過 |
| 2026-10-10 | Phase 1 以 iPhone 鏡像在正式環境真機驗收通過（#1001 從送出到確認）。後台人員改存資料庫：擁有者在「人員」頁把互動過的 LINE 帳號加為店員、設定是否收通知，不必改環境變數 |
| 2026-10-10 | **Phase 1 完成（待部署驗收）**：LIFF 七步驟表單、`POST /api/liff/bookings`、M2／M3／M4／M6／M9 Flex 卡片、後台 LINE 登入與白名單、待處理／等顧客／近期／全部清單、確認／婉拒／取消；單元與資料庫整合測試 25 項通過 |
| 2026-10-14 | 店家可在後台代客建立預約（只限已加好友的顧客，直接 `confirmed`，可不指定設計師）。服務項目與設計師改存資料庫，擁有者在後台「設定」頁維護。表單「服務對象」與「聯絡資料」合併為一步（共六步）；希望時段加「上午／下午時段皆可」，13:00 起算下午；後台「開始時間」改稱「預約時間」；提高淡色文字對比 |
| 2026-12-09 | 服務細項可設參考時間（`services.duration_minutes`，選填，1～600 分鐘，後台「設定」頁維護）；細項按鈕顯示「名稱 · X分」，點選後即時加總預估總時間（如「約 1 小時 30 分鐘，實際依現場髮況為準」），並同步顯示於確認頁、店家後台與 LINE 預約卡片 |
| 2026-10-16 | 顧客只要傳任何訊息、點卡片按鈕或打開預約表單就建檔（原本只有加好友與送出預約才會），店員才能在後台搜尋到從未預約過的既有好友並代客建單；LINE 名稱一天最多查一次 |
| 2026-10-15 | 設計師改為必選，移除內建的「不指定」選項（顧客表單與後台代客建單）；店家可自行新增一位名為「不指定」的設計師以利帳務統計。舊預約沒有設計師的顯示「—」 |
| 2026-10-15 | 設定頁加「刪除」：大項要先清空細項；被預約用過的細項與設計師不能刪（只能停用），沒用過的可直接刪 |
| 2026-10-15 | 服務改為「大項＋細項」：原本五項服務轉成大項、底下先空著，由店家在後台「設定」頁新增細項（細項一定屬於某個大項，可跨大項複選，卡片只顯示細項名稱）。Rich Menu「線上預約」改為送「預約」關鍵字回入口卡片，不直接開網頁 |
| 2026-10-15 | M1 入口卡片加「今日臨時預約，請撥打電話預約」與「撥打電話」按鈕；02-8285-7626 已停用，所有卡片只顯示 0903-141-633 |
| 2026-10-15 | 替代時段的顧客回覆期限改以分鐘計，預設 60 分鐘，後台可改（1 分鐘到 3 天）。逾期判定仍在後台讀取、顧客操作與每日排程時進行 |
| 2026-10-15 | 表單「希望日期」與「希望時段」合併為一步（共五步）。服務對象選「家人」「朋友」時姓名電話不預填，且送出後不覆蓋顧客「上次填的姓名電話」（只有「本人」才更新） |
| 2026-10-15 | 表單第五步加「備註（選填）」讓顧客留特殊需求：存 `bookings.customer_note`（最多 200 字），顯示在 M2 摘要卡片與後台詳情 |
| 2026-10-15 | 希望日期改為只能選一天（表單單選、API 只接受 1 天）。全站固定亮色主題：原範本在裝置深色模式下會把文字改成淺灰，白底卡片上看不清楚；次要文字再加深一級 |
| 2026-10-09 | **Phase 0 完成**：專案骨架、資料模型與 migration、Webhook 簽章驗證與事件處理、入口卡片、每日排程框架、LIFF 身分驗證端點，單元測試與正式 build 通過。LINE 後台設定待店家依 `docs/line-setup.md` 完成 |

### 0.1 店家資訊（卡片與設定檔使用）

| 項目 | 值 |
|---|---|
| 店名 | 哈囉沙龍 HALO HAIR SALON |
| 官方帳號 Basic ID | @xud1008h（帳號簡介另寫 @halosalon） |
| 地址 | 新北市蘆洲區重陽一街17號1F |
| 營業時間 | 10:30–19:00，週三、週四公休 |
| 預約電話 | 0903-141-633（02-8285-7626 已停用，2026-10-15 自卡片與設定移除） |
| 地圖 | https://maps.app.goo.gl/n75WY9w68H2Nv3ov9 （座標 25.081669, 121.480946） |
| Logo | 目前只有 LINE 頭像的 CDN 網址；Flex 圖片需要公開且穩定的 HTTPS 網址，上線前要把 Logo 檔放到專案 `public/brand/` |

---

## 1. 目標與範圍

**目標**：顧客在 LINE 聊天室內完成預約申請；系統收集結構化需求並即時通知店長；排班由店長人工確認；結果以 LINE 通知顧客；預約前一天提醒顧客。

**範圍**

| 編號 | 功能 | 說明 |
|---|---|---|
| F1 | 預約入口 | 關鍵字「預約」或 Rich Menu → 回覆 Flex 卡片 → 開啟 LIFF 表單 |
| F2 | LIFF 預約表單 | 七個欄位，見第 7 節 |
| F3 | 送出與摘要 | 表單送後端 → `liff.sendMessages()` 以顧客名義送出「預約申請 #編號」→ Webhook 比對 → Reply 摘要卡片（免費） |
| F4 | 店長通知 | Push 一則給店長個人帳號，卡片附「處理這筆預約」按鈕直達後台 |
| F5 | 店長處理 | 後台：確認 / 提出替代時段 / 婉拒 / 取消 |
| F6 | 結果通知 | Push 給顧客；替代時段卡片上的按鈕點一下即自動確認（postback → Reply，免費） |
| F7 | 隔日提醒 | 每天傍晚 Push 提醒明日有預約的顧客 |

**不做**：自動排班或衝突檢查、線上付款、設定管理介面（服務／設計師／時段以程式設定檔管理）、串接店家既有後台、多店。顧客自助取消列在 Phase 2。

---

## 2. 系統架構總覽

```
┌─────────────── LINE 平台 ───────────────┐
│  LINE 官方帳號 (Messaging API channel)    │◄── Webhook / Reply / Push ──┐
│  LINE Login channel ＋ 2 個 LIFF app      │◄── ID Token 驗證 ────────────┤
└──────────┬───────────────────┬──────────┘                              │
           │ 顧客 LINE App       │ 店長 LINE App                            │
           ▼                   ▼                                        ▼
   ┌───────────────┐   ┌───────────────┐          ┌──────────────────────────────┐
   │ LIFF 預約表單  │   │ 店家後台       │── HTTPS ─►│ Next.js on Vercel（單一專案）    │
   │ /liff/book    │   │ /admin        │          │  /api/line/webhook             │
   └───────────────┘   └───────────────┘          │  /api/liff/*   /api/admin/*    │
                                                  │  /api/jobs/daily（Vercel Cron）  │
                                                  └───────────────┬──────────────┘
                                                                  ▼
                                                      PostgreSQL（Prisma Postgres，Vercel Marketplace；Neon 亦可）
```

一個 Next.js 專案包含四個部分：顧客 LIFF 表單、店長後台、API（Webhook／LIFF／Admin）、每日排程。

---

## 3. LINE 平台設定清單

| 項目 | 設定 | 備註 |
|---|---|---|
| Provider | **同一個** Provider 底下建立所有 channel（正式與開發用） | ✔ 已查證：同 Provider 下所有 channel 共用 userId；跨 Provider 不同且無法搬移 |
| Messaging API channel（正式） | 綁定現有官方帳號；Webhook URL = `https://<prod-domain>/api/line/webhook`；Use webhook 開；Webhook redelivery 開（✔ 已查證預設關閉，需手動開）；取得 Channel secret 與 Channel access token | |
| 官方帳號管理後台 > 回應設定 | Webhook：開；自動回應訊息：關；加入好友歡迎訊息：關（改由 Webhook 回）；聊天：開（讓店長可人工回覆非預約訊息） | 「聊天」與 Webhook 並用：第三方文件說 2022 年底起可以，官方無明文 → Phase 0 在開發用帳號實測 |
| LINE Login channel | LIFF app「預約表單」：Endpoint = `https://<prod-domain>/liff/book`；Size = Full；Scopes = `profile`、`openid`、**`chat_message.write`**；加入好友選項 = normal，連結本官方帳號 | ✔ 已查證：`liff.sendMessages()` 需 `chat_message.write` 且使用者同意 |
| LIFF app「店家後台」 | Endpoint = `https://<prod-domain>/admin`；Scopes = `profile`、`openid` | 店長從通知卡片一鍵進後台 |
| Rich Menu | 由 `scripts/richmenu/deploy.ts` 以 Messaging API 建立並設為預設；三格都是送文字訊息：線上預約（送「預約」→ M1 入口卡片，不直接開 LIFF）、我的預約、店家資訊 | 換正式帳號只需換 token 重跑 |
| 開發用環境 | 另建一個免費官方帳號「哈囉沙龍 開發測試」＋ 對應 Messaging API channel ＋ 開發用 LIFF app（Endpoint 指向 ngrok 固定網域或 Vercel 的 `dev` 分支固定網址）；步驟見 `docs/line-setup.md` | LIFF Endpoint 必須是固定 HTTPS 網址，所以正式與開發要分開 |

---

## 4. 使用者流程

### 4.1 顧客送出預約申請

```mermaid
sequenceDiagram
  actor C as 顧客（LINE App）
  participant OA as LINE 平台／官方帳號
  participant LIFF as LIFF 預約表單
  participant BE as 後端（Vercel）
  participant DB as 資料庫
  actor S as 店長

  C->>OA: 傳「預約」或點 Rich Menu
  OA->>BE: Webhook message(text="預約")
  BE-->>OA: Reply 預約入口 Flex（免費）
  OA-->>C: 顯示「立即預約」卡片
  C->>LIFF: 點「立即預約」開啟 LIFF
  LIFF->>LIFF: liff.init() → 取得 ID Token
  LIFF->>BE: GET /api/liff/options（可選日期、上次姓名電話）
  C->>LIFF: 逐步填寫 → 確認 → 送出
  LIFF->>BE: POST /api/liff/bookings（ID Token ＋ 表單 ＋ Idempotency-Key）
  BE->>BE: 向 LINE 驗證 ID Token → userId
  BE->>DB: 建立 booking #1027（status=submitted）
  BE-->>S: Push M3 新預約通知（計入額度）
  BE-->>LIFF: 201 { code: "1027" }
  alt sendMessages 成功
    LIFF->>OA: liff.sendMessages("預約申請 #1027")（以顧客名義）
    OA->>BE: Webhook message(text="預約申請 #1027", userId)
    BE->>DB: 以 code ＋ userId 比對 → chat_message_received_at
    BE-->>OA: Reply M2 預約摘要（免費）
  else sendMessages 失敗（外部瀏覽器、拒絕授權…）
    LIFF->>BE: POST /api/liff/bookings/1027/summary-fallback
    BE-->>OA: Push M7 摘要補送（計入額度）
  end
  LIFF->>LIFF: 顯示完成畫面 → liff.closeWindow()
  OA-->>C: 聊天室顯示摘要卡片
```

### 4.2 店長處理與結果通知

```mermaid
sequenceDiagram
  actor S as 店長
  participant AD as 店家後台
  participant BE as 後端
  participant OA as LINE 平台
  actor C as 顧客

  S->>AD: 點通知卡片「處理這筆預約」→ 開啟 #1027
  alt 確認預約
    S->>AD: 選日期／開始時間／設計師 → 確認
    AD->>BE: POST /api/admin/bookings/1027/confirm
    BE-->>OA: Push M4 預約成功（計入額度）
    OA-->>C: 預約成功
  else 提出替代時段
    S->>AD: 勾 1～3 個替代時段 → 送出
    AD->>BE: POST /api/admin/bookings/1027/propose
    BE-->>OA: Push M5 替代時段（計入額度）
    OA-->>C: 顯示時段按鈕
    C->>OA: 點選其中一個（postback）
    OA->>BE: Webhook postback(a=pick, b=1027, p=2)
    BE->>BE: 檢查擁有者／狀態／期限 → confirmed
    BE-->>OA: Reply M4 預約成功（免費）
    BE-->>OA: Push 通知店長「顧客已確認」（計入額度，可關）
  else 婉拒
    S->>AD: 填原因 → 婉拒
    BE-->>OA: Push M6 婉拒通知（計入額度）
  end
```

### 4.3 隔日提醒

每天 18:00（台北時間）Vercel Cron 呼叫 `/api/jobs/daily`：找出 `confirmed` 且 `confirmed_date = 明天` 且尚未提醒的預約 → Push M9 → 記錄 `reminder_sent_at`。Hobby 方案的 Cron 實際觸發時間在 18:00～18:59 之間（✔ 已查證）。

---

## 5. 預約狀態機

```mermaid
stateDiagram-v2
  [*] --> submitted: 顧客送出表單
  submitted --> confirmed: 店長確認
  submitted --> proposed: 店長提出替代時段
  submitted --> declined: 店長婉拒
  proposed --> confirmed: 顧客點選其一
  proposed --> proposed: 店長重新提出
  proposed --> customer_rejected: 顧客「都不方便」
  proposed --> expired: 逾期未回應（預設 24h）
  customer_rejected --> proposed: 店長再提
  customer_rejected --> declined: 店長婉拒
  expired --> proposed: 店長再提
  submitted --> cancelled: 店長取消（Phase 2 加顧客取消）
  proposed --> cancelled: 同上
  confirmed --> cancelled: 同上
```

狀態轉移一律用條件式更新（`UPDATE … WHERE status = 'proposed'`），避免顧客連點或店長與顧客同時操作造成重複確認。每次轉移寫一筆 `booking_events`。

**逾期判定不靠排程**：顧客點 postback 時、店長開清單時，都以 `proposal_expires_at` 即時判定並順手更新狀態；每日排程再做一次掃描。

---

## 6. 訊息設計（Flex 卡片清單）

所有卡片都要有 `altText`。每次 Reply／Push 最多 5 個訊息物件；Flex carousel 最多 12 個 bubble、JSON 上限 50 KB（✔ 已查證）。

| 代號 | 觸發 | 傳送方式 | 內容 |
|---|---|---|---|
| M1 預約入口 | 關鍵字「預約」、Rich Menu「線上預約」 | Reply（免費） | 店名／主視覺、營業時間一行、「今日臨時預約，請撥打電話預約」、按鈕「立即預約」（URI → LIFF URL）與「撥打電話」（tel:） |
| M2 預約摘要 | 收到「預約申請 #編號」 | Reply（免費） | 「預約申請 #1027」、狀態「待店家確認」、服務、設計師、希望日期、希望時段（連續時段合併顯示，如 10:30–12:30、15:00–18:30）、服務對象、姓名、電話、提示「店家確認後會再通知您」 |
| M3 店長通知 | 新預約建立 | Push 店長（計次） | 同 M2 欄位 ＋ 按鈕「處理這筆預約」（URI → `https://liff.line.me/<adminLiffId>/bookings/1027`）、「撥打電話」（`tel:`，✔ 已查證可用） |
| M4 預約成功 | 店長確認／顧客點選替代時段 | Push（計次）／Reply（免費） | 日期時間（含星期）、設計師、服務、店址＋地圖連結、注意事項 |
| M5 替代時段 | 店長提出替代時段 | Push（計次） | 說明文字、1～3 個按鈕（postback，`displayText`「我選 10/15（三）14:00」）、「都不方便」、回覆期限 |
| M6 婉拒／取消通知 | 店長婉拒或取消 | Push（計次） | 原因、「重新預約」按鈕（開 LIFF） |
| M7 摘要補送 | LIFF 回報 `sendMessages()` 失敗 | Push（計次） | 同 M2 |
| M8 歡迎訊息 | follow 事件 | Reply（免費） | 歡迎文字 ＋「立即預約」按鈕 |
| M9 隔日提醒 | 每日排程 | Push（計次） | 明日時間、設計師、服務、店址、「如需更改請來電」 |
| M10 狀態回覆 | postback 按到已失效的按鈕 | Reply（免費） | 「這筆預約已處理（目前狀態：…）」 |

**Postback data 格式**（上限 300 字，✔ 已查證；不含個資）：

```
v=1&a=pick&b=1027&p=2      # 選擇替代時段 #2
v=1&a=none&b=1027          # 都不方便
```

後端處理 postback 時一律檢查：`source.userId` 是該筆預約擁有者、狀態允許、提案未過期。

---

## 7. LIFF 預約表單設計（已定案）

**路徑**：`/liff/book`，手機優先，單頁多步驟（進度條），每步可返回修改。

| 步驟 | 欄位 | 類型 | 選項／規則 |
|---|---|---|---|
| 1 | 服務內容 | 複選 | 依「大項」分組顯示「細項」（後台「設定」頁維護；初始五個大項：洗髮、剪髮、染髮、護髮、頭皮護理，底下細項由店家建立）；可跨大項複選，至少 1 項；沒有可選細項時提示來電預約 |
| 2 | 設計師 | 單選（必選） | 後台維護的設計師（初始：Gavin、Yoco）；沒有內建「不指定」，店家若需要可自行新增一位名為「不指定」的設計師，方便帳務統計 |
| 3 | 希望日期與時段 | 單選月曆＋複選 | 日期：明天起 3 週內（21 天），週三、週四公休不可選，只能選 1 天（API 也只接受 1 天）。時段：10:30、11:00、…、18:30，每半小時一段，共 17 段；提供「上午時段皆可」（13:00 前）、「下午時段皆可」（13:00 起）、「全選／清除」；至少 1 段 |
| 4 | 服務對象與聯絡資料 | 單選＋文字 | 服務對象：本人、家人、朋友。顧客姓名與聯絡電話：選「本人」時預填上次填的姓名電話（沒有就用 LINE 顯示名稱）；選「家人」「朋友」時留空由顧客填寫，送出後不覆蓋「上次填的資料」。電話為手機 `09` 開頭 10 碼。備註（選填，最多 200 字）：特殊需求，會顯示在摘要卡片與後台詳情的「顧客備註」 |
| 5 | 確認頁 | | 全部資料一覽、個資告知事項、「送出」（防重複點擊） |

**設定**：服務項目與設計師存資料庫（`services`、`designers`），擁有者在後台「設定」頁維護（新增、改名、排序、停用），顧客表單由 `GET /api/liff/options` 取得目前啟用的清單。時段、公休、服務對象等仍在設定檔：

```ts
// config/salon.ts
export const SLOT_START = '10:30', SLOT_END = '18:30', SLOT_STEP_MIN = 30;   // 17 段
export const AFTERNOON_START = '13:00';          // 「上午／下午時段皆可」的分界
export const BOOKING_WINDOW_DAYS = 21;
export const CLOSED_WEEKDAYS = [3, 4];           // 週三、週四公休（0 = 週日）
export const SERVICE_TARGETS = [{ code: 'self', label: '本人' }, { code: 'family', label: '家人' }, { code: 'friend', label: '朋友' }] as const;
```

**初始化與身分**

```ts
await liff.init({ liffId, withLoginOnExternalBrowser: true });
const idToken = liff.getIDToken();   // 送後端驗證；後端不信任前端傳的 userId
const ctx = liff.getContext();       // type === 'utou' 才能 sendMessages
```

**送出序列**

1. `POST /api/liff/bookings`（`Authorization: Bearer <idToken>`，`Idempotency-Key: <uuid>`）→ 回 `{ code }`。
2. 在 LINE 內且 `ctx.type !== 'external'` → `liff.sendMessages([{ type: 'text', text: '預約申請 #1027' }])`。
3. 失敗（拋錯、403）→ `POST /api/liff/bookings/1027/summary-fallback` 請後端 Push M7。
4. 顯示「已送出，請回到聊天室查看」→ `liff.closeWindow()`。

**限制（✔ 已查證）**：`liff.sendMessages()` 只能在 LINE 內、從聊天室開啟的 LIFF 使用；外部瀏覽器、「最近使用的服務」重新載入、拒絕 `chat_message.write` 都會 403。一次最多 5 個訊息物件；文字訊息會觸發 Webhook（Flex 不會，所以必須用文字）。`liff.closeWindow()` 在外部瀏覽器不保證有效。

---

## 8. 店家後台設計（範圍縮小版）

**路徑**：`/admin`，響應式，手機優先。店長從 M3 卡片的「處理這筆預約」直接開到該筆（LIFF 深連結），電腦上用 LINE Login 登入同一個頁面。

**權限**：LINE userId ∈ 環境變數 `ADMIN_LINE_USER_IDS`（目前一人）。

| 頁面 | 功能 |
|---|---|
| 待處理 | `submitted`、`customer_rejected`、`expired` 的預約，依送出時間排序，顯示等待時長 |
| 預約詳情 | 顧客資料（含撥號）、需求、同一顧客的歷史預約；操作：**確認**（日期＋預約時間＋設計師）、**提出替代時段**（1～3 組日期＋時間＋設計師，期限以分鐘計，預設 60 分鐘，可改 1 分鐘到 3 天）、**婉拒**（原因）、**取消**（已確認者） |
| 新增預約 | 店家代客建立：從最近互動的顧客挑人（可用 LINE 名稱／姓名／電話搜尋，已封鎖者不可選），填服務、設計師、日期時間後直接成立為 `confirmed` 並 Push M4；不受「明天起三週內」與「同時 2 筆」限制 |
| 近期預約 | `confirmed` 依日期排序，可切換設計師；用來核對排班與提醒狀態 |
| 系統 | 本月訊息額度使用量（LINE quota API）、最近一次提醒排程結果 |
| 設定 | 服務大項與細項：新增大項、在大項底下新增細項、改名、上下移、停用／啟用、把細項搬到別的大項、刪除；設計師：新增、改名、上下移、停用／啟用、刪除（擁有者；`config/salon.ts` 的 `CATALOG_EDIT_BY_STAFF` 開啟時所有後台人員都可改，測試期間暫時開啟）。刪除限制：大項底下要先清空；被任何預約用過的細項／設計師不能刪，只能停用（舊預約要靠它顯示名稱） |

「確認」時的日期預設帶入顧客希望日期、時間下拉為 17 個半小時段（可改任意時間）、設計師預設帶入顧客指定者，「不指定」時由店長選。

---

## 9. 資料模型（PostgreSQL）

服務（大項 `service_categories`、細項 `services`）與設計師（`designers`）存資料庫，預約只存細項代碼；時段、公休來自設定檔；預約需求存成陣列快照。改版前的舊服務列停用且 `category_id` 為 null，只用來顯示歷史預約的名稱。

```
customers          id, line_user_id (unique), display_name, picture_url,
                   last_name, last_phone, is_following, created_at, updated_at

bookings           id, code (unique，顯示為 #1027), customer_id, line_user_id,
                   idempotency_key (unique with line_user_id),
                   customer_name, phone, service_target,            -- self|family|friend
                   services text[],                                 -- ['wash','cut']
                   designer text?,                                  -- 設計師 code（必選；null 只出現在改版前的舊資料）
                   preferred_dates date[], preferred_slots text[],  -- ['10:30','11:00']
                   status, chat_message_received_at?, summary_sent_at?,
                   confirmed_date?, confirmed_start_time?, confirmed_designer?,
                   store_note?, customer_note?, decline_reason?, proposal_expires_at?,
                   reminder_sent_at?, created_at, updated_at

booking_proposals  id, booking_id, seq (1..3), date, start_time, designer?,
                   status (open | chosen | void)

booking_events     id, booking_id, actor (customer|store|system), actor_id?,
                   action, payload jsonb, created_at

webhook_events     webhook_event_id (pk), received_at         -- 去重，每日清理 30 天前
message_log        id, kind (reply|push), to_user_id, booking_id?, template,
                   ok, error?, created_at                      -- 追蹤額度與除錯
```

**預約編號**：全域遞增整數，從 1001 起，顯示為 `#1027`。

---

## 10. API 設計

**LIFF（顧客）**：Header `Authorization: Bearer <LIFF ID Token>`。後端以 `POST https://api.line.me/oauth2/v2.1/verify`（`id_token` + `client_id`）驗證，取 `sub` 當 userId（✔ 已查證）。

| 方法 | 路徑 | 說明 |
|---|---|---|
| GET | `/api/liff/options` | 可選日期（21 天扣公休）、時段清單、上次姓名／電話、個資告知文字 |
| POST | `/api/liff/bookings` | 建立預約；回 `{ id, code, status }`；同一顧客未結案預約上限 2 筆；`Idempotency-Key` 重送回同一筆 |
| POST | `/api/liff/bookings/:code/summary-fallback` | `sendMessages()` 失敗時呼叫；僅當 `chat_message_received_at` 與 `summary_sent_at` 皆為空才 Push M7 |
| GET | `/api/liff/bookings` | 我的預約（Phase 2） |
| POST | `/api/liff/bookings/:code/cancel` | 顧客取消（Phase 2） |

**Webhook**：`POST /api/line/webhook`

```ts
export async function POST(req: Request) {
  const body = await req.text();
  if (!validateSignature(body, CHANNEL_SECRET, req.headers.get('x-line-signature'))) {
    return new Response('invalid signature', { status: 401 });
  }
  waitUntil(handleEvents(JSON.parse(body).events));   // @vercel/functions：先回 200，處理在背景完成
  return new Response('ok');
}
```

- HMAC-SHA256（Channel secret）base64 後比對 `x-line-signature`（✔ 已查證）。
- 以 `webhookEventId` 去重；`deliveryContext.isRedelivery = true` 代表重送（✔ 已查證）。
- Reply token 一分鐘內、單次使用（✔ 已查證）；處理函式只做 DB 查詢與一次 Reply。
- 任何一對一的訊息（含貼圖、圖片）或 postback 都先把顧客建檔並更新 LINE 名稱（一天內更新過就不再查 LINE），後台「新增預約」與「人員」頁才搜得到；顧客打開 LIFF 表單（`GET /api/liff/options`）也會建檔。
- 事件路由：`follow` → M8；`unfollow` → 標記不再 push；`message/text` 命中 `^預約申請\s*#?(\d+)$` → 比對 → M2，找不到則回「找不到這筆預約，請重新填寫」；命中「預約」關鍵字 → M1；其他文字不回覆，留給店長在官方帳號「聊天」人工處理；`postback` → pick / none。
- 處理「預約申請」訊息前呼叫 loading 動畫 API（`/v2/bot/chat/loading/start`）。

**Admin**：LINE Login（後台 LIFF 的 ID Token）→ 驗證 → 檢查白名單 → 發 httpOnly session cookie。

| 方法 | 路徑 | 說明 |
|---|---|---|
| POST | `/api/admin/auth/line` | ID Token → session |
| GET | `/api/admin/bookings?view=pending\|upcoming` | 清單（讀取時順手把逾期提案標為 `expired`） |
| GET | `/api/admin/bookings/:id` | 詳情＋事件紀錄 |
| POST | `/api/admin/bookings` | 店家代客建立預約：`{ lineUserId, customerName, phone, serviceTarget?, services, designer, date, startTime, note? }`，直接 `confirmed` → M4；`Idempotency-Key` 重送回同一筆 |
| GET | `/api/admin/customers?q=` | 挑選顧客：最近互動的 50 位，可用 LINE 名稱／姓名／電話搜尋 |
| GET | `/api/admin/catalog` | 大項、細項（含停用與舊項目）與設計師清單，後台顯示名稱與設定頁共用 |
| POST | `/api/admin/catalog/categories` | 新增大項 `{ label }` |
| PATCH | `/api/admin/catalog/categories/:id` | 大項改名／停用／排序 `{ label?, isActive?, move? }`；停用後若沒有任何可選細項會被擋 |
| DELETE | `/api/admin/catalog/categories/:id` | 刪除大項；底下還有細項時回 409 |
| POST | `/api/admin/catalog/:kind` | 新增（`kind`＝`services`｜`designers`）`{ label, categoryId? }`；細項必須帶 `categoryId` |
| PATCH | `/api/admin/catalog/:kind/:id` | `{ label?, isActive?, move?: 'up'\|'down', categoryId? }` 改名／停用／排序／（細項）搬大項；至少保留一個可選細項、一位可選設計師 |
| DELETE | `/api/admin/catalog/:kind/:id` | 刪除細項／設計師；被任何預約用過（細項：`services` 含其 code；設計師：`designer`／`confirmed_designer`／替代時段）時回 409，請改用停用 |
| POST | `/api/admin/bookings/:id/confirm` | `{ date, start_time, designer }` → M4 |
| POST | `/api/admin/bookings/:id/propose` | `{ options: [{date,start_time,designer}], expiresInMinutes }`（預設 60，1～4320）→ M5 |
| POST | `/api/admin/bookings/:id/decline` | `{ reason }` → M6 |
| POST | `/api/admin/bookings/:id/cancel` | → M6 |
| GET | `/api/admin/quota` | 轉呼叫 LINE `GET /v2/bot/message/quota/consumption` |

**排程（配合 Vercel Hobby「每天一次」限制）**

| 時間 | 端點 | 工作 |
|---|---|---|
| 每天 18:00 台北（`0 10 * * *` UTC，實際 18:00～18:59） | `GET /api/jobs/daily`（Vercel 自動帶 `Authorization: Bearer $CRON_SECRET`） | 1) 明日提醒 M9；2) 逾期提案 → `expired` 並 Push 店長；3) 清理 30 天前 `webhook_events`；4) 補掃 `submitted` 且摘要未送出者（罕見） |

若日後需要更即時的排程（例如提案逾期即時通知），升級 Vercel Pro 可用每分鐘 Cron，或用外部免費排程器（cron-job.org）每 10 分鐘呼叫受保護端點。目前設計不依賴這些。

---

## 11. 關鍵技術細節與邊界情況

1. **預約以後端 POST 為準**，聊天室那則訊息只是換取免費 reply token 的手段；`sendMessages()` 失敗由 LIFF 當場回報後端補送 M7。顧客永遠會看到摘要，店長永遠會收到通知。
2. **訊息比對**：code ＋ `source.userId` ＋ 狀態 `submitted`；他人手打「預約申請 #1027」不會命中。
3. **Webhook 先回 200 再處理**：用 `waitUntil`（`@vercel/functions`）讓函式在回應後繼續跑；若環境不支援則同步處理再回 200（一次 Reply 約 0.3 秒，可接受）。
4. **幂等**：Webhook 以 `webhookEventId` 去重；後台操作用狀態條件更新；LIFF 送出帶 `Idempotency-Key`；提醒以 `reminder_sent_at` 防重送。
5. **資料庫冷啟動**：若用 Neon 免費方案，閒置 5 分鐘後暫停，首次查詢多約 0.5～1 秒；Prisma Postgres 無此問題。兩者對 reply token 一分鐘窗口都無影響。
6. **時區**：全系統 `Asia/Taipei`；日期用 `DATE`、時間用 `TIME`；Cron 以 UTC 設定。
7. **顧客封鎖官方帳號**：push 失敗；後台標示「無法通知，請電話聯繫」。
8. **外部瀏覽器開 LIFF**：`withLoginOnExternalBrowser` 讓他登入；跳過 `sendMessages()`，直接走 M7。
9. **首次授權畫面**：第一次開 LIFF 會看到同意 `profile`／`chat_message.write` 的畫面；拒絕後 `sendMessages()` 403，走 M7。
10. **同時多筆**：同一顧客未結案預約上限 2 筆；超過時 LIFF 顯示既有預約。
11. **替代時段被搶**：不做自動衝突檢查；店長提出的時段視為已保留。
12. **希望時段的呈現**：連續半小時合併為區間（10:30、11:00、11:30 → 10:30–12:00），卡片與後台都這樣顯示；日期超過 6 天時摘要為「10/12、10/13、10/15 …等 8 天」。

---

## 12. 訊息額度與費用

✔ 已查證（LINE 官方 pricing 文件）：**Reply 不計入每月訊息數；Push 計入**，以送達人數計，一次 request 內 5 個訊息物件仍算 1 則。

台灣方案（LINE Biz 官方 FAQ；**2026/11/1 起調價**，官方只公告有調整，第三方整理為中／高用量各加 200 元）：

| 方案 | 月費（未稅） | 每月免費則數 | 加購 |
|---|---|---|---|
| 輕用量（目前） | 0 元 | 200 則 | 不可 |
| 中用量 | 800 元（11/1 起約 1,000 元） | 3,000 則 | 不可，需升級 |
| 高用量 | 1,200 元（11/1 起約 1,400 元） | 6,000 則 | 可，每則 0.2 元起 |

**每筆預約的 Push 用量（1 位店長）**

| 情境 | Push 則數 |
|---|---|
| 店長通知 M3 | 1 |
| 店長直接確認 M4 | 1 |
| 走替代時段：M5 ＋ 店長收到「顧客已確認」 | 1 ＋ 1（可關） |
| 隔日提醒 M9 | 1 |
| 摘要補送 M7（少數） | 1 |

一般情境每筆 **3 則**（通知、結果、提醒），免費 200 則約支撐 **每月 60～65 筆預約**。超過就需升級中用量；後台的額度頁會顯示當月用量，用到 160 則時 Push 提醒店長。

**省額度的開關**（設定檔可關）：顧客確認替代時段後是否 Push 店長；隔日提醒是否開啟。

---

## 13. 安全與個資

- Webhook 簽章驗證；LIFF 身分一律由後端驗 ID Token；後台白名單；session cookie `HttpOnly; Secure; SameSite=Lax`。
- Postback data 不含個資；每個 postback 重新檢查擁有者與狀態。
- LIFF 送出限流（每位顧客每 10 分鐘最多 3 次）。
- 電話號碼不寫入 log；通知卡片給店長顯示完整號碼（店長需撥號）。
- 表單確認頁放個資告知事項（蒐集目的：預約聯繫；保存期限：最後一次預約後 1 年）；每日排程刪除逾期資料（Phase 3）。
- 所有金鑰放 Vercel 環境變數；`CRON_SECRET` 保護排程端點。

---

## 14. 技術選型與部署（已定案，附兩個提醒）

| 層面 | 決定 |
|---|---|
| 框架 | Next.js 15（App Router）、TypeScript、Node.js 22 |
| LINE SDK | `@line/bot-sdk`（Messaging API、簽章驗證、型別）、`@line/liff`（前端） |
| 資料庫 | PostgreSQL：Prisma Postgres（透過 Vercel Marketplace 建立，免費方案 1 GB、每月 20 萬次操作、無自動休眠，機房選東京 `hnd1`）；Neon 亦可（免費方案閒置 5 分鐘會休眠）。Prisma ORM ＋ `@prisma/adapter-pg`，`DATABASE_URL`（pooled）＋ `DIRECT_URL`（migration） |
| 託管 | Vercel Hobby，函式區域設為東京 `hnd1`（LINE 平台在日本）；Vercel Cron 每日一次 |
| UI | Tailwind CSS；LIFF 表單與後台皆手機優先 |
| 驗證 | zod（表單與 API schema 共用） |
| 測試 | Vitest：狀態機、訊息解析、時段合併、Flex builder、簽章驗證；LIFF 表單用 Playwright ＋ mock liff |
| 本機開發 | `cloudflared tunnel`（Webhook 與開發用 LIFF Endpoint 都要 HTTPS）；`.env.example` |

**提醒 1：Vercel Hobby 條款**（✔ 已查證 Vercel Fair Use Guidelines）：Hobby 限「非商業個人用途」，商業用途定義包含「宣傳產品或服務的販售」以及「收費為他人建置或託管網站」。髮廊預約系統很可能被歸類為商業用途。選項：
- 接受風險先用 Hobby 上線，被 Vercel 通知時再升級（通常會先通知再處理）。
- 直接用 Vercel Pro（每位成員每月 20 美元），同時解除 Cron 每日一次的限制。
- 改用沒有此限制的平台（Zeabur、Fly.io、Cloudflare Workers）；本設計是標準 Next.js，搬遷成本低。

**決定（2026-10-09）**：接受風險，先用 Hobby 完成程式；正式商用時再評估 Pro 或其他平台。程式不使用 Vercel 專屬功能（`waitUntil` 與 Cron 都有替代方案）。

**提醒 2：Vercel Hobby 的 Cron 每天只能一次、誤差 ±59 分鐘**（✔ 已查證）。本設計已將所有排程壓成每天一次，其餘靠事件觸發與讀取時判定。

**專案結構**

```
halo-line/
├─ app/
│  ├─ liff/book/               顧客預約表單（LIFF，client component）
│  ├─ admin/                   店家後台（登入、待處理、詳情、近期、系統）
│  └─ api/
│     ├─ line/webhook/         Webhook
│     ├─ liff/                 顧客 API
│     ├─ admin/                後台 API
│     └─ jobs/daily/           每日排程（CRON_SECRET 保護）
├─ lib/
│  ├─ line/                    client、簽章、ID Token 驗證、Flex builders（M1～M10）
│  ├─ booking/                 狀態機、服務層、編號、時段合併
│  └─ notify/                  notifyStore()／notifyCustomer()
├─ config/salon.ts             服務、設計師、時段、公休、文案
├─ prisma/schema.prisma
├─ vercel.json                 crons: [{ path: "/api/jobs/daily", schedule: "0 10 * * *" }]
├─ docs/plan.md
└─ .env.example
```

**環境變數**

```
LINE_CHANNEL_SECRET            Messaging API channel
LINE_CHANNEL_ACCESS_TOKEN      Messaging API channel
LINE_LOGIN_CHANNEL_ID          驗證 ID Token 用
NEXT_PUBLIC_LIFF_ID_BOOK       預約表單 LIFF
NEXT_PUBLIC_LIFF_ID_ADMIN      後台 LIFF
ADMIN_LINE_USER_IDS            店長 userId（逗號分隔）
DATABASE_URL / DIRECT_URL      Neon
CRON_SECRET / SESSION_SECRET
APP_BASE_URL                   產生 LIFF 深連結與地圖連結
```

Vercel 的 Production 與 Preview 環境分別填正式與開發用 channel 的值。

---

## 15. 開發階段與里程碑

| 階段 | 內容 | 預估 |
|---|---|---|
| Phase 0 平台與骨架（✅ 程式部分已完成 2026-10-09） | 開發用官方帳號與 channel、兩個 LIFF app、Rich Menu；Next.js 專案、Prisma schema、Neon、Webhook 簽章驗證通過、隧道、`.env.example`、Vercel 專案與環境變數；實測「聊天＋Webhook 並用」 | 1～2 天 |
| Phase 1 MVP（✅ 2026-10-10） | F1 入口卡片 → F2 LIFF 表單 → F3 送出／摘要（含 M7 補送）→ F4 店長通知 → F5 後台待處理＋確認／婉拒 → F6 結果通知 → F7 隔日提醒 Cron | 約 2 週 |
| Phase 2 替代時段與取消（✅ 2026-10-10） | M5 替代時段 ＋ postback 自動確認、逾期處理、店長取消、顧客取消、「我的預約」 | 約 1 週 |
| Phase 3 營運強化 | 額度儀表板與預警、資料保存期限清理、設計師本人通知、完成／未到統計 | 視需求 |
| 上線 | 正式 channel 切換、Rich Menu 上架、店長教學、觀察第一週用量 | 1 天 |

---

## 16. 已確認事項與剩餘小項

第 16 節原列的七題已全部確認（見第 0 節決策紀錄）。剩餘的小項不影響開工：

1. **卡片上的預約電話**：只顯示 0903-141-633（02-8285-7626 已停用，2026-10-15 移除）。
2. **Logo 檔案**：請提供 PNG 或 JPG（建議正方形、1024px），放到 `public/brand/logo.png`；M1 入口卡片的橫幅圖另需一張 2:1 的店內照片或主視覺（可先用 Logo 代替）。
3. **預約注意事項文案**（M4 預約成功卡片用）：例如「請提前 5 分鐘到店」「染燙請預留 3 小時」。*預設：先放通用文案，上線前替換。*
---

## 17. 風險與限制

| 風險 | 影響 | 對策 |
|---|---|---|
| Vercel Hobby 禁止商業用途 | 專案可能被要求升級或停用 | 第 14 節提醒 1；設計可搬遷 |
| Hobby Cron 每日一次、誤差 ±59 分 | 提醒時間不精準、逾期處理延後 | 提醒接受 1 小時誤差；逾期改讀取時判定 |
| 官方帳號「聊天」與 Webhook 並用的實際行為 | 店長人工回覆與機器人互相干擾 | Phase 0 在開發用帳號實測；關閉自動回應與歡迎訊息 |
| `liff.sendMessages()` 失敗 | 顧客看不到摘要 | POST 為準 ＋ LIFF 回報 ＋ M7 補送 |
| 2026/11/1 LINE 調價 | 每月成本 | 免費方案約 60 筆／月；後台額度預警 |
| Reply token 一分鐘限制 | 摘要回覆失敗 | Webhook 先回 200；處理輕量化；失敗走 M7 |
| 資料庫免費方案限制 | Prisma Postgres 每月 20 萬次操作、10 條 pooled 連線；Neon 閒置休眠 | 用量遠低於上限；連線池上限設小（max 2～5） |
| 顧客封鎖官方帳號 | 收不到結果 | 後台標示並提示電話聯繫 |

---

## 附錄：已查證的官方文件

- LIFF API reference（`liff.sendMessages()`、`liff.closeWindow()`、`liff.getContext()`）：https://developers.line.biz/en/reference/liff/
- Messaging API reference（reply token、postback、Flex 限制、Webhook 簽章與 `webhookEventId`）：https://developers.line.biz/en/reference/messaging-api/
- Webhook redelivery（預設關閉、以 `webhookEventId` 去重）：https://developers.line.biz/en/docs/messaging-api/receiving-messages/
- Messaging API pricing（Reply 不計費、Push 計費）：https://developers.line.biz/en/docs/messaging-api/pricing/
- 同 Provider 共用 userId：https://developers.line.biz/en/faq/ 、https://developers.line.biz/en/docs/line-developers-console/overview/
- ID Token 驗證：https://developers.line.biz/en/docs/line-login/verify-id-token/
- 加入好友選項（bot link）：https://developers.line.biz/en/docs/line-login/link-a-bot/
- 台灣官方帳號方案與 2026/11/1 調價公告：https://tw.linebiz.com/faq/oa-price/message-price-list/
- Vercel Cron 限制（Hobby 每日一次、±59 分）：https://vercel.com/docs/cron-jobs/usage-and-pricing
- Vercel Fair Use（Hobby 非商業用途）：https://vercel.com/docs/limits/fair-use-guidelines
- Vercel Functions 限制（Hobby 最長 300 秒）：https://vercel.com/docs/functions/limitations
