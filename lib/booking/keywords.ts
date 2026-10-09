/** 顧客從 LIFF 以自己名義送出的訊息：預約申請 #1027 */
const BOOKING_REQUEST_RE = /^預約申請\s*#?\s*(\d{1,9})\s*$/;

export function bookingRequestMessage(code: number): string {
  return `預約申請 #${code}`;
}

export function parseBookingRequest(text: string): number | null {
  const m = BOOKING_REQUEST_RE.exec(text.trim());
  return m ? Number(m[1]) : null;
}

/** 觸發預約入口卡片的關鍵字：預約、我要預約、線上預約、預約剪髮… */
const KEYWORD_RE = /^(?:我要|我想|想要|想|要)?(?:線上|網路)?預約(?:服務|剪髮|染髮|燙髮|洗髮|護髮)?[!！。~～]*$/;

export function isBookingKeyword(text: string): boolean {
  return KEYWORD_RE.test(text.replace(/\s+/g, ''));
}

/** 查詢／取消預約的關鍵字 */
const MY_BOOKINGS_RE = /^(?:我的預約|查詢預約|查預約|預約查詢|取消預約|我要取消|取消)[!！。~～]*$/;

export function isMyBookingsKeyword(text: string): boolean {
  return MY_BOOKINGS_RE.test(text.replace(/\s+/g, ''));
}

/** 店家資訊關鍵字（Rich Menu 第三格） */
const STORE_INFO_RE = /^(?:店家資訊|店家資料|營業時間|地址|怎麼去|電話)[?？!！。]*$/;

export function isStoreInfoKeyword(text: string): boolean {
  return STORE_INFO_RE.test(text.replace(/\s+/g, ''));
}
