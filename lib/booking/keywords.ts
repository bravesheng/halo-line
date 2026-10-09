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
