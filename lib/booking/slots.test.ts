import { describe, expect, it } from 'vitest';
import { ALL_SLOTS, formatSlotRanges, formatSlotStarts, generateSlots, mergeSlotRanges, normalizeSlots, slotPeriod, slotsOfPeriod } from './slots';

describe('slots', () => {
  it('10:30 到 18:30 每半小時共 17 段', () => {
    expect(ALL_SLOTS).toHaveLength(17);
    expect(ALL_SLOTS[0]).toBe('10:30');
    expect(ALL_SLOTS[16]).toBe('18:30');
    expect(generateSlots('09:00', '10:00', 30)).toEqual(['09:00', '09:30', '10:00']);
  });

  it('normalizeSlots 去重、排序、過濾無效值', () => {
    expect(normalizeSlots(['15:00', '10:30', '10:30', '25:00', '10:45'])).toEqual(['10:30', '15:00']);
  });

  it('連續時段合併成區間', () => {
    expect(mergeSlotRanges(['10:30', '11:00', '11:30', '15:00'])).toEqual([
      { start: '10:30', end: '12:00' },
      { start: '15:00', end: '15:30' },
    ]);
    expect(formatSlotRanges(['18:30', '18:00', '10:30'])).toBe('10:30–11:00、18:00–19:00');
    expect(formatSlotRanges([])).toBe('');
    expect(formatSlotStarts(['11:00', '10:30', '10:30', '15:00'])).toBe('10:30、11:00、15:00');
  });
});

describe('上午／下午時段（13:00 起算下午）', () => {
  it('slotPeriod 以 13:00 為界', () => {
    expect(slotPeriod('10:30')).toBe('morning');
    expect(slotPeriod('12:30')).toBe('morning');
    expect(slotPeriod('13:00')).toBe('afternoon');
    expect(slotPeriod('18:30')).toBe('afternoon');
  });
  it('slotsOfPeriod 拆出兩組，合起來是全部 17 段', () => {
    const morning = slotsOfPeriod('morning');
    const afternoon = slotsOfPeriod('afternoon');
    expect(morning).toEqual(['10:30', '11:00', '11:30', '12:00', '12:30']);
    expect(afternoon[0]).toBe('13:00');
    expect(afternoon[afternoon.length - 1]).toBe('18:30');
    expect(morning.length + afternoon.length).toBe(17);
  });
});
