import { describe, expect, it } from 'vitest';
import { addDays, availableDates, formatDateListZh, formatDateZh, isYmd, todayYmd, weekdayOf } from './dates';

describe('dates', () => {
  it('台北時間的今天', () => {
    // UTC 17:30 = 台北隔天 01:30
    expect(todayYmd(new Date('2026-10-09T17:30:00Z'))).toBe('2026-10-10');
    expect(todayYmd(new Date('2026-10-09T15:59:00Z'))).toBe('2026-10-09');
  });

  it('可選日期：明天起 21 天，扣掉週三週四', () => {
    const dates = availableDates({ today: '2026-10-09', windowDays: 21, closedWeekdays: [3, 4] });
    expect(dates[0]).toBe('2026-10-10');
    expect(dates[dates.length - 1]).toBe('2026-10-30');
    expect(dates).toHaveLength(15);
    expect(dates.some((d) => weekdayOf(d) === 3 || weekdayOf(d) === 4)).toBe(false);
    expect(dates).not.toContain('2026-10-14');
    expect(dates).not.toContain('2026-10-15');
  });

  it('日期格式與驗證', () => {
    expect(formatDateZh('2026-10-15')).toBe('10/15（四）');
    expect(formatDateZh('2026-01-04', { withYear: true })).toBe('2026/1/4（日）');
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(isYmd('2026-02-29')).toBe(false);
    expect(isYmd('2028-02-29')).toBe(true);
    expect(isYmd('2026-10-9')).toBe(false);
  });

  it('多日期摘要', () => {
    expect(formatDateListZh(['2026-10-13', '2026-10-10'])).toBe('10/10（六）、10/13（二）');
    const many = availableDates({ today: '2026-10-09', windowDays: 14, closedWeekdays: [] });
    expect(formatDateListZh(many)).toBe('10/10（六）、10/11（日）、10/12（一） …等 14 天');
  });
});
