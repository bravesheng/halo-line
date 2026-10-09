import { BOOKING_WINDOW_DAYS, CLOSED_WEEKDAYS, TIMEZONE } from '@/config/salon';

/** 日期一律以 'YYYY-MM-DD' 字串處理，避免時區換算出錯 */
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

export function ymdToUtcDate(ymd: string): Date {
  const m = YMD.exec(ymd);
  if (!m) throw new Error(`invalid date: ${ymd}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function utcDateToYmd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isYmd(s: string): boolean {
  if (!YMD.test(s)) return false;
  const d = ymdToUtcDate(s);
  return !Number.isNaN(d.getTime()) && utcDateToYmd(d) === s;
}

export function addDays(ymd: string, n: number): string {
  const d = ymdToUtcDate(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDateToYmd(d);
}

/** 0 = 週日 … 6 = 週六 */
export function weekdayOf(ymd: string): number {
  return ymdToUtcDate(ymd).getUTCDay();
}

/** 台北時間的今天 */
export function todayYmd(now: Date = new Date(), timeZone: string = TIMEZONE): string {
  // en-CA 的格式正好是 YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isClosedDay(ymd: string, closedWeekdays: readonly number[] = CLOSED_WEEKDAYS): boolean {
  return closedWeekdays.includes(weekdayOf(ymd));
}

export interface AvailableDatesOptions {
  today?: string;
  windowDays?: number;
  closedWeekdays?: readonly number[];
}

/** 明天起 windowDays 天內、扣掉公休日的可選日期 */
export function availableDates(opts: AvailableDatesOptions = {}): string[] {
  const today = opts.today ?? todayYmd();
  const windowDays = opts.windowDays ?? BOOKING_WINDOW_DAYS;
  const closed = opts.closedWeekdays ?? CLOSED_WEEKDAYS;
  const out: string[] = [];
  for (let i = 1; i <= windowDays; i++) {
    const d = addDays(today, i);
    if (!closed.includes(weekdayOf(d))) out.push(d);
  }
  return out;
}

const WEEKDAY_ZH = ['日', '一', '二', '三', '四', '五', '六'];

/** '2026-10-15' → '10/15（四）' */
export function formatDateZh(ymd: string, opts: { withYear?: boolean } = {}): string {
  const m = YMD.exec(ymd);
  if (!m) throw new Error(`invalid date: ${ymd}`);
  const year = opts.withYear ? `${Number(m[1])}/` : '';
  return `${year}${Number(m[2])}/${Number(m[3])}（${WEEKDAY_ZH[weekdayOf(ymd)]}）`;
}

/** 多個日期的摘要顯示；超過 max 個時只列前三個加總數 */
export function formatDateListZh(dates: readonly string[], max = 6): string {
  const sorted = [...new Set(dates)].sort();
  if (sorted.length <= max) return sorted.map((d) => formatDateZh(d)).join('、');
  return `${sorted
    .slice(0, 3)
    .map((d) => formatDateZh(d))
    .join('、')} …等 ${sorted.length} 天`;
}
