import { describe, expect, it } from 'vitest';

import {
  addMonthsToMonthYear,
  getCurrentInvoiceMonthYear,
  getInvoiceClosingDateLabel,
  getInvoiceDueDateLabel,
  getInvoiceMonthYearForPurchaseDate,
} from '@/utils/invoiceCycle';

describe('invoiceCycle', () => {
  describe('addMonthsToMonthYear', () => {
    it('advances and rewinds across year boundaries', () => {
      expect(addMonthsToMonthYear({ month: 11, year: 2026 }, 2)).toEqual({
        month: 1,
        year: 2027,
      });
      expect(addMonthsToMonthYear({ month: 1, year: 2026 }, -1)).toEqual({
        month: 12,
        year: 2025,
      });
    });
  });

  describe('getInvoiceMonthYearForPurchaseDate', () => {
    it('places purchases strictly before closingDay in the current cycle and on/after closingDay in the next cycle', () => {
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-09', 10, 17),
      ).toEqual({ month: 3, year: 2026 });

      // Purchase on the exact closing day moves to the next cycle (matches backend rule)
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-10', 10, 17),
      ).toEqual({ month: 4, year: 2026 });

      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-11', 10, 17),
      ).toEqual({ month: 4, year: 2026 });
    });

    it('shifts invoice month forward when closingDay is greater than dueDay', () => {
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-20', 25, 5),
      ).toEqual({ month: 4, year: 2026 });

      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-25', 25, 5),
      ).toEqual({ month: 5, year: 2026 });
    });

    it('clamps closingDay 30/31 to February 28 (non-leap) and 29 (leap year)', () => {
      // Non-leap year (2026): February ends on 28
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-02-27', 31, 5),
      ).toEqual({ month: 3, year: 2026 });
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-02-28', 31, 5),
      ).toEqual({ month: 4, year: 2026 });

      // Leap year (2028): February ends on 29
      expect(
        getInvoiceMonthYearForPurchaseDate('2028-02-28', 31, 5),
      ).toEqual({ month: 3, year: 2028 });
      expect(
        getInvoiceMonthYearForPurchaseDate('2028-02-29', 31, 5),
      ).toEqual({ month: 4, year: 2028 });
    });

    it('falls back to fallbackDate month/year when input is invalid', () => {
      const fallback = new Date(2026, 6, 15);
      expect(
        getInvoiceMonthYearForPurchaseDate('invalid-date', 10, 20, fallback),
      ).toEqual({ month: 7, year: 2026 });
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-10', 0, 20, fallback),
      ).toEqual({ month: 7, year: 2026 });
      expect(
        getInvoiceMonthYearForPurchaseDate('2026-03-10', 10, 32, fallback),
      ).toEqual({ month: 7, year: 2026 });
    });
  });

  describe('getCurrentInvoiceMonthYear', () => {
    it('uses referenceDate to compute current open invoice month/year', () => {
      const beforeClosing = new Date(2026, 3, 9, 12, 0, 0);
      const onClosing = new Date(2026, 3, 10, 12, 0, 0);

      expect(getCurrentInvoiceMonthYear(10, 20, beforeClosing)).toEqual({
        month: 4,
        year: 2026,
      });
      expect(getCurrentInvoiceMonthYear(10, 20, onClosing)).toEqual({
        month: 5,
        year: 2026,
      });
    });
  });

  describe('date labels with clamping', () => {
    it('clamps due date in February and 30-day months', () => {
      expect(getInvoiceDueDateLabel(31, 2, 2026)).toBe('28/02/2026');
      expect(getInvoiceDueDateLabel(31, 2, 2028)).toBe('29/02/2028');
      expect(getInvoiceDueDateLabel(31, 4, 2026)).toBe('30/04/2026');
      expect(getInvoiceDueDateLabel(undefined, 4, 2026)).toBe('--/--/----');
    });

    it('computes closing date in previous month when closingDay > dueDay and clamps February', () => {
      expect(getInvoiceClosingDateLabel(31, 5, 3, 2026)).toBe('28/02/2026');
      expect(getInvoiceClosingDateLabel(31, 5, 3, 2028)).toBe('29/02/2028');
      expect(getInvoiceClosingDateLabel(10, 20, 3, 2026)).toBe('10/03/2026');
      expect(getInvoiceClosingDateLabel(undefined, 20, 3, 2026)).toBe(
        '--/--/----',
      );
    });
  });
});
