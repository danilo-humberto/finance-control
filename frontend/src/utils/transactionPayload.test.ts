import { describe, expect, it } from 'vitest';

import {
  buildRecurringTransactionPayload,
  buildTransactionPayload,
} from '@/utils/transactionPayload';

const sampleInvoiceOptions = [
  { id: 'current', month: 4, year: 2026 },
  { id: 'next', month: 5, year: 2026 },
];

describe('transactionPayload', () => {
  describe('buildTransactionPayload', () => {
    it('builds a credit card expense payload with installments and invoice start', () => {
      const payload = buildTransactionPayload({
        amountValue: 600,
        description: '  Mercado do mês  ',
        invoiceOptions: sampleInvoiceOptions,
        isEditMode: false,
        note: '  Compra semanal ',
        paymentMethod: 'CREDIT_CARD',
        purchaseDate: '2026-04-05',
        selectedCardId: 'card-1',
        selectedCategoryId: 'cat-food',
        selectedSubcategoryId: 'sub-market',
        selectedInvoiceId: 'next',
        summaryInstallments: 3,
        transactionType: 'EXPENSE',
      });

      expect(payload).toEqual({
        description: 'Mercado do mês',
        amount: 600,
        transactionType: 'EXPENSE',
        paymentMethod: 'CREDIT_CARD',
        purchaseDate: '2026-04-05',
        categoryId: 'cat-food',
        subcategoryId: 'sub-market',
        installmentsCount: 3,
        creditCardId: 'card-1',
        invoiceStartMonth: 5,
        invoiceStartYear: 2026,
        notes: 'Compra semanal',
      });
    });

    it('preserves INCOME and PIX when editing without attaching credit card fields', () => {
      const payload = buildTransactionPayload({
        amountValue: 5000,
        description: 'Salário',
        invoiceOptions: sampleInvoiceOptions,
        isEditMode: true,
        note: '',
        paymentMethod: 'PIX',
        purchaseDate: '2026-04-01',
        selectedCardId: 'card-1',
        selectedCategoryId: 'cat-income',
        selectedSubcategoryId: '',
        selectedInvoiceId: 'current',
        summaryInstallments: 6,
        transactionType: 'INCOME',
      });

      expect(payload).toEqual({
        description: 'Salário',
        amount: 5000,
        transactionType: 'INCOME',
        paymentMethod: 'PIX',
        purchaseDate: '2026-04-01',
        categoryId: 'cat-income',
        subcategoryId: null,
        installmentsCount: 1,
        notes: '',
      });
      expect(payload.creditCardId).toBeUndefined();
      expect(payload.invoiceStartMonth).toBeUndefined();
      expect(payload.invoiceStartYear).toBeUndefined();
    });

    it('rejects INCOME on CREDIT_CARD', () => {
      expect(() =>
        buildTransactionPayload({
          amountValue: 100,
          description: 'Reembolso',
          invoiceOptions: sampleInvoiceOptions,
          isEditMode: false,
          note: '',
          paymentMethod: 'CREDIT_CARD',
          purchaseDate: '2026-04-01',
          selectedCardId: 'card-1',
          selectedCategoryId: 'cat-income',
          selectedInvoiceId: 'current',
          summaryInstallments: 1,
          transactionType: 'INCOME',
        }),
      ).toThrow('Receitas não podem ser lançadas no cartão de crédito.');
    });

    it('validates required description, positive amount, ISO date, category and card fields', () => {
      const base = {
        amountValue: 150,
        description: 'Farmácia',
        invoiceOptions: sampleInvoiceOptions,
        isEditMode: false,
        note: '',
        paymentMethod: 'CREDIT_CARD' as const,
        purchaseDate: '2026-04-05',
        selectedCardId: 'card-1',
        selectedCategoryId: 'cat-health',
        selectedInvoiceId: 'current',
        summaryInstallments: 1,
        transactionType: 'EXPENSE' as const,
      };

      expect(() =>
        buildTransactionPayload({ ...base, description: '   ' }),
      ).toThrow('Informe a descrição do lançamento.');

      expect(() =>
        buildTransactionPayload({ ...base, amountValue: 0 }),
      ).toThrow('Informe um valor válido.');

      expect(() =>
        buildTransactionPayload({ ...base, amountValue: -10 }),
      ).toThrow('Informe um valor válido.');

      expect(() =>
        buildTransactionPayload({ ...base, purchaseDate: '05/04/2026' }),
      ).toThrow('Selecione a data do lançamento.');

      expect(() =>
        buildTransactionPayload({ ...base, selectedCategoryId: '' }),
      ).toThrow('Selecione uma categoria.');

      expect(() =>
        buildTransactionPayload({ ...base, selectedCardId: '' }),
      ).toThrow('Selecione um cartão.');

      expect(() =>
        buildTransactionPayload({ ...base, selectedInvoiceId: 'missing' }),
      ).toThrow('Selecione a fatura de destino.');

      expect(() =>
        buildTransactionPayload({ ...base, summaryInstallments: 0 }),
      ).toThrow('Informe uma quantidade válida de parcelas.');
    });
  });

  describe('buildRecurringTransactionPayload', () => {
    it('builds recurring credit card payload with billingDay and UTC noon startDate', () => {
      const payload = buildRecurringTransactionPayload({
        amountValue: 55.9,
        description: ' Streaming ',
        note: ' Plano família ',
        paymentMethod: 'CREDIT_CARD',
        purchaseDate: '2026-04-15',
        selectedCardId: 'card-1',
        selectedCategoryId: 'cat-subs',
        selectedSubcategoryId: 'sub-video',
        transactionType: 'EXPENSE',
      });

      expect(payload).toEqual({
        description: 'Streaming',
        amount: 55.9,
        transactionType: 'EXPENSE',
        paymentMethod: 'CREDIT_CARD',
        categoryId: 'cat-subs',
        subcategoryId: 'sub-video',
        creditCardId: 'card-1',
        billingDay: 15,
        startDate: '2026-04-15T12:00:00.000Z',
        notes: 'Plano família',
      });
    });

    it('omits creditCardId for non-card recurring income and blocks INCOME on CREDIT_CARD', () => {
      const incomePayload = buildRecurringTransactionPayload({
        amountValue: 8000,
        description: 'Salário mensal',
        note: '',
        paymentMethod: 'PIX',
        purchaseDate: '2026-04-05',
        selectedCardId: 'card-1',
        selectedCategoryId: 'cat-income',
        transactionType: 'INCOME',
      });

      expect(incomePayload.creditCardId).toBeUndefined();
      expect(incomePayload.billingDay).toBe(5);
      expect(incomePayload.transactionType).toBe('INCOME');

      expect(() =>
        buildRecurringTransactionPayload({
          amountValue: 8000,
          description: 'Salário mensal',
          note: '',
          paymentMethod: 'CREDIT_CARD',
          purchaseDate: '2026-04-05',
          selectedCardId: 'card-1',
          selectedCategoryId: 'cat-income',
          transactionType: 'INCOME',
        }),
      ).toThrow('Receitas recorrentes não podem usar cartão de crédito.');
    });
  });
});
