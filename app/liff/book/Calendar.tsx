'use client';

import { addDays, weekdayOf } from '@/lib/booking/dates';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

/** 以可選日期清單畫出週曆；不可選的日子（公休、超出範圍）顯示為灰色 */
export function Calendar({
  dates,
  selected,
  disabledDates = [],
  onToggle,
}: {
  dates: string[];
  selected: string[];
  disabledDates?: string[];
  onToggle: (ymd: string) => void;
}) {
  if (dates.length === 0) return <p className="text-sm text-gray-700">目前沒有可預約的日期</p>;
  const available = new Set(dates);
  const selectedSet = new Set(selected);
  const disabledSet = new Set(disabledDates);
  const first = dates[0];
  const last = dates[dates.length - 1];
  const start = addDays(first, -weekdayOf(first));
  const end = addDays(last, 6 - weekdayOf(last));
  const cells: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
  const weeks: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  let lastMonth = '';
  return (
    <div className="select-none">
      <div className="grid grid-cols-7 text-center text-xs text-gray-700">
        {WEEK.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>
      {weeks.map((week) => {
        const month = week.find((d) => available.has(d))?.slice(0, 7) ?? '';
        const showMonth = month && month !== lastMonth;
        if (showMonth) lastMonth = month;
        return (
          <div key={week[0]}>
            {showMonth && (
              <div className="mt-2 text-xs font-medium text-gray-700">
                {Number(month.slice(0, 4))} 年 {Number(month.slice(5, 7))} 月
              </div>
            )}
            <div className="grid grid-cols-7 gap-1 py-1">
              {week.map((d) => {
                const ok = available.has(d) && !disabledSet.has(d);
                const on = selectedSet.has(d);
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!ok}
                    onClick={() => onToggle(d)}
                    aria-pressed={on}
                    className={[
                      'aspect-square rounded-lg text-sm',
                      !ok ? 'text-gray-400' : on ? 'bg-rose-700 font-semibold text-white' : 'bg-gray-100 text-gray-800',
                    ].join(' ')}
                  >
                    {Number(d.slice(8, 10))}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
