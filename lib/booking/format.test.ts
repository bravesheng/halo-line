import { describe, expect, it } from 'vitest';
import { requestRows } from '@/components/admin/format';
import { bookingSummaryRows, formatPreferredOptions, parsePreferredOptions, serviceDurationText } from '@/lib/booking/format';
import {
  displayEstimatedDuration,
  formatApproxDurationZh,
  formatDurationZh,
  serviceChipLabel,
  sumServiceDuration,
  type Catalog,
} from '@/lib/catalog';
import {
  buildConfirmedFlex,
  buildMyBookingsFlex,
  buildProposalFlex,
  buildReminderFlex,
  buildSummaryFlex,
} from '@/lib/line/flex/booking';

const catalogWithDurations: Catalog = {
  categories: [{ id: 1, label: '洗剪染', sortOrder: 1, isActive: true }],
  services: [
    { id: 1, code: 'wash', label: '基礎洗髮', durationMinutes: 30, sortOrder: 1, isActive: true, categoryId: 1 },
    { id: 2, code: 'cut', label: '造型剪髮', durationMinutes: 60, sortOrder: 2, isActive: true, categoryId: 1 },
    { id: 3, code: 'consult', label: '現場諮詢', durationMinutes: null, sortOrder: 3, isActive: true, categoryId: 1 },
  ],
  designers: [{ id: 1, code: 'gavin', label: 'Gavin', sortOrder: 1, isActive: true }],
};

describe('服務參考時間加總與格式化', () => {
  it('單項按鈕文字：有填分鐘顯示「名稱 · X分」，未填只顯示名稱', () => {
    expect(serviceChipLabel({ label: '基礎洗髮', durationMinutes: 30 })).toBe('基礎洗髮 · 30分');
    expect(serviceChipLabel({ label: '現場諮詢', durationMinutes: null })).toBe('現場諮詢');
    expect(serviceChipLabel({ label: '現場諮詢' })).toBe('現場諮詢');
  });

  it('加總所選服務分鐘數：未填者與未知代碼不計入，重複代碼不重複加總', () => {
    expect(sumServiceDuration(['wash', 'cut'], catalogWithDurations.services)).toBe(90);
    expect(sumServiceDuration(['wash', 'consult', 'unknown'], catalogWithDurations.services)).toBe(30);
    expect(sumServiceDuration(['wash', 'wash'], catalogWithDurations.services)).toBe(30);
    expect(sumServiceDuration(['consult'], catalogWithDurations.services)).toBe(0);
    expect(sumServiceDuration([], catalogWithDurations.services)).toBe(0);
  });

  it('中文時長格式與表單常態顯示文字：未選顯示「尚未選擇」、已選未設時間顯示「依現場髮況評估」', () => {
    expect(formatDurationZh(0)).toBe('');
    expect(formatDurationZh(-10)).toBe('');
    expect(formatDurationZh(30)).toBe('30 分鐘');
    expect(formatDurationZh(60)).toBe('1 小時');
    expect(formatDurationZh(90)).toBe('1 小時 30 分鐘');
    expect(formatDurationZh(120)).toBe('2 小時');
    expect(formatApproxDurationZh(0)).toBe('');
    expect(formatApproxDurationZh(90)).toBe('約 1 小時 30 分鐘');
    expect(displayEstimatedDuration([], catalogWithDurations.services)).toBe('尚未選擇');
    expect(displayEstimatedDuration(['wash', 'cut'], catalogWithDurations.services)).toBe('約 1 小時 30 分鐘');
    expect(displayEstimatedDuration(['consult'], catalogWithDurations.services)).toBe('依現場髮況評估');
  });

  it('預約摘要、後台詳情與 LINE Flex 卡片：有參考時間時顯示預估時間，未填時不顯示', () => {
    expect(serviceDurationText(['wash', 'cut'], catalogWithDurations)).toBe('約 1 小時 30 分鐘');
    expect(serviceDurationText(['consult'], catalogWithDurations)).toBe('');

    const sample = {
      id: 1050,
      status: 'submitted',
      services: ['wash', 'cut', 'consult'],
      designer: 'gavin',
      preferredDates: ['2026-12-11'],
      preferredSlots: ['10:30'],
      serviceTarget: 'self',
      customerName: '王小美',
      phone: '0912345678',
      confirmedDate: '2026-12-11',
      confirmedStartTime: '10:30',
      confirmedDesigner: 'gavin',
      storeNote: null,
      customerNote: null,
      declineReason: null,
      createdAt: '2026-12-09T00:00:00.000Z',
    };

    const summaryWithDuration = bookingSummaryRows(sample, catalogWithDurations);
    expect(summaryWithDuration).toContainEqual(['預估時間', '約 1 小時 30 分鐘（實際依現場髮況為準）']);

    const adminRows = requestRows(sample, catalogWithDurations);
    expect(adminRows).toContainEqual(['預估時間', '約 1 小時 30 分鐘']);

    // 只選未填時間的項目時，不出現「預估時間」列
    const noDurationSample = { ...sample, services: ['consult'] };
    expect(bookingSummaryRows(noDurationSample, catalogWithDurations).some(([k]) => k === '預估時間')).toBe(false);
    expect(requestRows(noDurationSample, catalogWithDurations).some(([k]) => k === '預估時間')).toBe(false);

    // LINE Flex 卡片 JSON 皆包含預估時間
    expect(JSON.stringify(buildSummaryFlex(sample, catalogWithDurations))).toContain('約 1 小時 30 分鐘');
    expect(JSON.stringify(buildConfirmedFlex(sample, catalogWithDurations))).toContain('約 1 小時 30 分鐘');
    expect(JSON.stringify(buildReminderFlex(sample, catalogWithDurations))).toContain('約 1 小時 30 分鐘');
    expect(
      JSON.stringify(
        buildProposalFlex(
          {
            id: sample.id,
            services: sample.services,
            options: [{ seq: 1, date: '2026-12-12', startTime: '14:00', designer: 'gavin' }],
            expiresAt: new Date('2026-12-10T10:00:00Z'),
          },
          catalogWithDurations,
        ),
      ),
    ).toContain('約 1 小時 30 分鐘');
    expect(JSON.stringify(buildMyBookingsFlex([sample], catalogWithDurations))).toContain('約 1 小時 30 分鐘');
  });

  it('兩個希望日期各自搭配時段：格式化與舊資料相容', () => {
    const opts = [
      { date: '2026-12-12', slots: ['13:00', '13:30'] },
      { date: '2026-12-13', slots: ['10:30'] },
    ];
    expect(formatPreferredOptions(opts)).toBe('12/12（六） 13:00、13:30；12/13（日） 10:30');
    expect(parsePreferredOptions(opts)).toEqual(opts);
    expect(parsePreferredOptions(null)).toBeNull();
    expect(parsePreferredOptions([])).toBeNull();

    const withPaired = {
      id: 1051,
      status: 'submitted',
      services: ['wash'],
      designer: 'gavin',
      preferredDates: ['2026-12-12', '2026-12-13'],
      preferredSlots: ['10:30', '13:00', '13:30'],
      preferredOptions: opts,
      serviceTarget: 'self',
      customerName: '王小美',
      phone: '0912345678',
      confirmedDate: null,
      confirmedStartTime: null,
      confirmedDesigner: null,
      storeNote: null,
      customerNote: null,
      declineReason: null,
      createdAt: '2026-12-09T00:00:00.000Z',
    };
    expect(bookingSummaryRows(withPaired, catalogWithDurations)).toContainEqual([
      '希望時間',
      '12/12（六） 13:00、13:30；12/13（日） 10:30',
    ]);
    expect(requestRows(withPaired, catalogWithDurations)).toContainEqual([
      '希望時間',
      '12/12（六） 13:00、13:30；12/13（日） 10:30',
    ]);
  });
});
