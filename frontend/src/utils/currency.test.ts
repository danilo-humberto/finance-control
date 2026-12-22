import { describe, expect, it } from 'vitest';

import {
  formatCurrencyAmount,
  formatSignedBalance,
  formatTransactionAmount,
} from '@/utils/currency';
import {
  formatCurrencyInput,
  getInvoiceOptions,
  parseCurrencyInput,
} from '@/utils/transactionForm';

function normalizeSpaces(value: string) {
  return value.replace(/\u00a0/g, ' ');
}

describe('currency and balance formatting', () => {
  it('formats BRL, USD and EUR currency values and normalizes -0', () => {
    expect(normalizeSpaces(formatCurrencyAmount(1250.5, 'BRL'))).toBe(
      'R$ 1.250,50',
    );
    expect(normalizeSpaces(formatCurrencyAmount(1250.5, 'USD'))).toBe(
      '$1,250.50',
    );
    expect(normalizeSpaces(formatCurrencyAmount(1250.5, 'EUR'))).toBe(
      '1.250,50 €',
    );
    expect(normalizeSpaces(formatCurrencyAmount(-0, 'BRL'))).toBe('R$ 0,00');
  });

  it('keeps explicit minus sign for negative balances and omits it for zero/positive balances', () => {
    const formatBrl = (value: number) =>
      normalizeSpaces(formatCurrencyAmount(value, 'BRL'));

    expect(formatSignedBalance(-6860.3, formatBrl)).toBe('-R$ 6.860,30');
    expect(formatSignedBalance(0, formatBrl)).toBe('R$ 0,00');
    expect(formatSignedBalance(-0, formatBrl)).toBe('R$ 0,00');
    expect(formatSignedBalance(2450.75, formatBrl)).toBe('R$ 2.450,75');
  });

  it('prefixes income with + and expense with - regardless of raw sign', () => {
    const formatBrl = (value: number) =>
      normalizeSpaces(formatCurrencyAmount(value, 'BRL'));

    expect(formatTransactionAmount(500, true, formatBrl)).toBe('+ R$ 500,00');
    expect(formatTransactionAmount(139.9, false, formatBrl)).toBe(
      '- R$ 139,90',
    );
    expect(formatTransactionAmount(-139.9, false, formatBrl)).toBe(
      '- R$ 139,90',
    );
  });

  it('parses and formats masked currency inputs accurately', () => {
    const formatBrl = (value: number) =>
      normalizeSpaces(formatCurrencyAmount(value, 'BRL'));

    expect(parseCurrencyInput('R$ 1.234,56')).toBe(1234.56);
    expect(parseCurrencyInput('')).toBe(0);
    expect(formatCurrencyInput('000', formatBrl)).toBe('');
    expect(formatCurrencyInput('123456', formatBrl)).toBe('R$ 1.234,56');
  });

  it('generates three sequential invoice options aligned with card closing cycle', () => {
    const options = getInvoiceOptions('2026-02-28', {
      id: 'card-1',
      name: 'Nubank',
      lastFourDigits: '1234',
      limitAmount: 5000,
      usedLimit: 0,
      availableLimit: 5000,
      closingDay: 31,
      dueDay: 5,
      color: '#820ad1',
      isActive: true,
    });

    expect(options).toEqual([
      { id: 'current', label: 'Fatura atual', detail: '04/2026', month: 4, year: 2026 },
      { id: 'next', label: 'Próxima fatura', detail: '05/2026', month: 5, year: 2026 },
      { id: 'second-next', label: 'Segunda próxima', detail: '06/2026', month: 6, year: 2026 },
    ]);
  });
});
