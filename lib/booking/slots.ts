import { AFTERNOON_START, SLOT_END, SLOT_START, SLOT_STEP_MIN } from '@/config/salon';

export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) throw new Error(`invalid time: ${hhmm}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`invalid time: ${hhmm}`);
  return h * 60 + min;
}

export function toHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generateSlots(start = SLOT_START, end = SLOT_END, stepMin = SLOT_STEP_MIN): string[] {
  const out: string[] = [];
  for (let t = toMinutes(start); t <= toMinutes(end); t += stepMin) out.push(toHHMM(t));
  return out;
}

/** 全部可選時段（17 段） */
export const ALL_SLOTS: readonly string[] = generateSlots();

export function isValidSlot(slot: string): boolean {
  return ALL_SLOTS.includes(slot);
}

export type SlotPeriod = 'morning' | 'afternoon';

/** 13:00（AFTERNOON_START）之前算上午，之後算下午 */
export function slotPeriod(slot: string, afternoonStart = AFTERNOON_START): SlotPeriod {
  return toMinutes(slot) < toMinutes(afternoonStart) ? 'morning' : 'afternoon';
}

/** 某個時段群組（上午／下午）內的全部時段，供表單「上午時段皆可」「下午時段皆可」使用 */
export function slotsOfPeriod(period: SlotPeriod, slots: readonly string[] = ALL_SLOTS): string[] {
  return slots.filter((s) => slotPeriod(s) === period);
}

/** 去重、過濾無效值、依時間排序 */
export function normalizeSlots(slots: readonly string[]): string[] {
  const set = new Set(slots.filter(isValidSlot));
  return [...set].sort((a, b) => toMinutes(a) - toMinutes(b));
}

export interface SlotRange {
  start: string;
  end: string;
}

/** 連續的半小時段合併成區間，例如 10:30、11:00、11:30 → 10:30–12:00 */
export function mergeSlotRanges(slots: readonly string[], stepMin = SLOT_STEP_MIN): SlotRange[] {
  const ranges: SlotRange[] = [];
  for (const slot of normalizeSlots(slots)) {
    const t = toMinutes(slot);
    const last = ranges[ranges.length - 1];
    if (last && toMinutes(last.end) === t) {
      last.end = toHHMM(t + stepMin);
    } else {
      ranges.push({ start: slot, end: toHHMM(t + stepMin) });
    }
  }
  return ranges;
}

export function formatSlotRanges(slots: readonly string[]): string {
  return mergeSlotRanges(slots)
    .map((r) => `${r.start}–${r.end}`)
    .join('、');
}

/**
 * 給顧客與店家看的顯示：只列開始時間（10:30、11:00、15:00），
 * 不合併成區間，避免顧客誤以為整段時間內到店都可以。
 */
export function formatSlotStarts(slots: readonly string[]): string {
  return normalizeSlots(slots).join('、');
}
