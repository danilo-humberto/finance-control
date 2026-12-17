import {
  addMonths,
  calculateInvoiceCycle,
  clampDayToMonth,
  getBusinessDateParts,
  getCurrentCycleMonthYear,
} from './business-date.util';

describe('business-date.util', () => {
  it('uses business timezone (America/Sao_Paulo) to avoid late-night UTC day rollover', () => {
    // 2026-03-31 23:30 BRT === 2026-04-01 02:30 UTC
    const lateNightBrt = new Date('2026-04-01T02:30:00.000Z');
    const parts = getBusinessDateParts(lateNightBrt, 'America/Sao_Paulo');

    expect(parts).toEqual({ year: 2026, month: 3, day: 31 });
  });

  it('treats purchase on exact closing day as next invoice (Option A)', () => {
    const onClosingDay = new Date(Date.UTC(2026, 2, 10)); // 10/03/2026
    const beforeClosingDay = new Date(Date.UTC(2026, 2, 9)); // 09/03/2026

    expect(calculateInvoiceCycle(beforeClosingDay, 10, 17)).toEqual({
      month: 3,
      year: 2026,
    });
    expect(calculateInvoiceCycle(onClosingDay, 10, 17)).toEqual({
      month: 4,
      year: 2026,
    });
  });

  it('clamps closingDay in February so monthly recurrences never collide with March', () => {
    const jan = new Date(Date.UTC(2026, 0, clampDayToMonth(30, 1, 2026)));
    const feb = new Date(Date.UTC(2026, 1, clampDayToMonth(30, 2, 2026)));
    const mar = new Date(Date.UTC(2026, 2, clampDayToMonth(30, 3, 2026)));

    expect(calculateInvoiceCycle(jan, 30, 10)).toEqual({ month: 3, year: 2026 });
    expect(calculateInvoiceCycle(feb, 30, 10)).toEqual({ month: 4, year: 2026 });
    expect(calculateInvoiceCycle(mar, 30, 10)).toEqual({ month: 5, year: 2026 });
  });

  it('handles negative and positive month offsets across years', () => {
    expect(addMonths({ month: 1, year: 2026 }, -1)).toEqual({
      month: 12,
      year: 2025,
    });
    expect(addMonths({ month: 12, year: 2026 }, 2)).toEqual({
      month: 2,
      year: 2027,
    });
  });

  it('computes current cycle month/year using business timezone', () => {
    // 2026-03-31 23:30 BRT === 2026-04-01 02:30 UTC
    const lateNightBrt = new Date('2026-04-01T02:30:00.000Z');

    expect(
      getCurrentCycleMonthYear(null, lateNightBrt, 'America/Sao_Paulo'),
    ).toEqual({
      month: 3,
      year: 2026,
    });
  });
});
