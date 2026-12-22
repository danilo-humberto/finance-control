import { InstallmentStatus, Prisma } from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import type {
  CreditCardResponse,
  CreditCardsService,
} from '../credit-cards/credit-cards.service';
import type { RecurringTransactionsService } from '../recurring-transactions/recurring-transactions.service';
import type { TransactionsService } from '../transactions/transactions.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let prismaService: {
    transaction: {
      aggregate: jest.Mock;
      findMany: jest.Mock;
    };
    installment: {
      aggregate: jest.Mock;
      groupBy: jest.Mock;
    };
  };
  let creditCardsService: {
    findAll: jest.Mock;
  };
  let transactionsService: {
    getMonthlyExpensesByCategory: jest.Mock;
    findAll: jest.Mock;
  };
  let recurringTransactionsService: {
    ensureMaterializedThrough: jest.Mock;
  };
  let service: DashboardService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const now = new Date('2026-12-05T12:00:00.000Z');

  const cardPaid: CreditCardResponse = {
    id: 'card-paid',
    name: 'Nubank',
    lastFourDigits: '1111',
    limitAmount: 2000,
    usedLimit: 300,
    availableLimit: 1700,
    closingDay: 10,
    dueDay: 17,
    color: '#820ad1',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const cardOpen: CreditCardResponse = {
    id: 'card-open',
    name: 'Inter',
    lastFourDigits: '2222',
    limitAmount: 3000,
    usedLimit: 900,
    availableLimit: 2100,
    closingDay: 25,
    dueDay: 5,
    color: '#ff7a00',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const cardInactive: CreditCardResponse = {
    id: 'card-inactive',
    name: 'Antigo',
    lastFourDigits: '9999',
    limitAmount: 5000,
    usedLimit: 0,
    availableLimit: 5000,
    closingDay: 1,
    dueDay: 10,
    color: '#64748b',
    isActive: false,
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    prismaService = {
      transaction: {
        aggregate: jest.fn(),
        findMany: jest.fn(),
      },
      installment: {
        aggregate: jest.fn(),
        groupBy: jest.fn(),
      },
    };
    creditCardsService = {
      findAll: jest.fn(),
    };
    transactionsService = {
      getMonthlyExpensesByCategory: jest.fn(),
      findAll: jest.fn(),
    };
    recurringTransactionsService = {
      ensureMaterializedThrough: jest.fn().mockResolvedValue(undefined),
    };

    service = new DashboardService(
      prismaService as unknown as PrismaService,
      creditCardsService as unknown as CreditCardsService,
      transactionsService as unknown as TransactionsService,
      recurringTransactionsService as unknown as RecurringTransactionsService,
    );
  });

  it('computes real KPIs, paid invoice status, committed limit and previous-month delta', async () => {
    creditCardsService.findAll.mockResolvedValue([
      cardPaid,
      cardOpen,
      cardInactive,
    ]);
    transactionsService.getMonthlyExpensesByCategory.mockResolvedValue({
      month: 12,
      year: 2026,
      total: 1500,
      categories: [],
    });
    transactionsService.findAll.mockResolvedValue({
      items: [],
      meta: { total: 0, page: 1, limit: 5, totalPages: 0 },
      summary: { income: 0, expense: 0, balance: 0 },
    });

    // 1st aggregate = monthly income, 2nd = prev month non-card expenses
    prismaService.transaction.aggregate
      .mockResolvedValueOnce({ _sum: { amount: new Prisma.Decimal('1200.00') } })
      .mockResolvedValueOnce({ _sum: { amount: new Prisma.Decimal('400.00') } });
    prismaService.installment.aggregate.mockResolvedValue({
      _sum: { amount: new Prisma.Decimal('600.00') },
    });
    prismaService.installment.groupBy.mockResolvedValue([
      {
        creditCardId: cardPaid.id,
        invoiceYear: 2026,
        invoiceMonth: 12,
        status: InstallmentStatus.PAID,
        _sum: { amount: new Prisma.Decimal('450.00') },
      },
      {
        creditCardId: cardOpen.id,
        invoiceYear: 2026,
        invoiceMonth: 12,
        status: InstallmentStatus.OPEN,
        _sum: { amount: new Prisma.Decimal('600.00') },
      },
      {
        creditCardId: cardOpen.id,
        invoiceYear: 2026,
        invoiceMonth: 12,
        status: InstallmentStatus.PAID,
        _sum: { amount: new Prisma.Decimal('150.00') },
      },
    ]);

    const result = await service.getSummary(userId, {
      month: 12,
      year: 2026,
    });

    expect(result.month).toBe(12);
    expect(result.year).toBe(2026);
    expect(result.kpis).toEqual({
      openInvoicesTotal: 600,
      committedLimitTotal: 1200,
      totalCreditLimit: 5000,
      committedLimitPercentage: 24,
      monthlyExpenses: 1500,
      previousMonthExpenses: 1000,
      monthlyExpensesChangePercent: 50,
      monthlyIncome: 1200,
      monthlyBalance: -300,
      nextInvoice: {
        creditCardId: cardOpen.id,
        cardName: cardOpen.name,
        cardColor: cardOpen.color,
        openAmount: 600,
        dueDate: '2026-12-05',
        month: 12,
        year: 2026,
      },
    });

    // Fully paid invoice must show PAID and openAmount = 0 (fixes F1)
    const paidInvoice = result.currentInvoices.find(
      (inv) => inv.creditCardId === cardPaid.id,
    );
    expect(paidInvoice).toMatchObject({
      status: InstallmentStatus.PAID,
      total: 450,
      openAmount: 0,
      paidAmount: 450,
      usedLimit: 300,
      usedPercentage: 15,
    });

    // Inactive card must be excluded from currentInvoices and totals
    expect(
      result.currentInvoices.find(
        (inv) => inv.creditCardId === cardInactive.id,
      ),
    ).toBeUndefined();

    // Recent transactions must exclude future dates
    expect(transactionsService.findAll).toHaveBeenCalledWith(userId, {
      page: 1,
      limit: 5,
      includeFuture: false,
    });
  });

  describe('getCommitmentForecast', () => {
    it('projects 6 months separating installments from card and non-card recurring expenses', async () => {
      prismaService.installment.groupBy
        .mockResolvedValueOnce([
          {
            invoiceYear: 2026,
            invoiceMonth: 12,
            _sum: { amount: new Prisma.Decimal('400.50') },
            _count: { _all: 2 },
          },
          {
            invoiceYear: 2027,
            invoiceMonth: 1,
            _sum: { amount: new Prisma.Decimal('250.00') },
            _count: { _all: 1 },
          },
        ])
        .mockResolvedValueOnce([
          {
            invoiceYear: 2026,
            invoiceMonth: 12,
            _sum: { amount: new Prisma.Decimal('59.90') },
            _count: { _all: 1 },
          },
          {
            invoiceYear: 2027,
            invoiceMonth: 1,
            _sum: { amount: new Prisma.Decimal('59.90') },
            _count: { _all: 1 },
          },
        ]);

      prismaService.transaction.findMany.mockResolvedValue([
        {
          amount: new Prisma.Decimal('120.00'),
          purchaseDate: new Date('2026-12-10T00:00:00.000Z'),
        },
        {
          amount: new Prisma.Decimal('120.00'),
          purchaseDate: new Date('2027-02-10T00:00:00.000Z'),
        },
      ]);

      const result = await service.getCommitmentForecast(userId, {
        month: 12,
        year: 2026,
        months: 6,
      });

      expect(
        recurringTransactionsService.ensureMaterializedThrough,
      ).toHaveBeenCalledWith(userId, 2027, 5);

      expect(result.monthsCount).toBe(6);
      expect(result.creditCardId).toBeNull();
      expect(result.months).toHaveLength(6);
      expect(result.months[0]).toEqual({
        month: 12,
        year: 2026,
        installmentsAmount: 400.5,
        installmentsCount: 2,
        recurringAmount: 179.9,
        recurringCount: 2,
        totalAmount: 580.4,
      });
      expect(result.months[1]).toEqual({
        month: 1,
        year: 2027,
        installmentsAmount: 250,
        installmentsCount: 1,
        recurringAmount: 59.9,
        recurringCount: 1,
        totalAmount: 309.9,
      });
      expect(result.months[2]).toEqual({
        month: 2,
        year: 2027,
        installmentsAmount: 0,
        installmentsCount: 0,
        recurringAmount: 120,
        recurringCount: 1,
        totalAmount: 120,
      });
      expect(result.totalInstallments).toBe(650.5);
      expect(result.totalRecurring).toBe(359.8);
      expect(result.totalCommitted).toBe(1010.3);
      expect(result.averageMonthly).toBe(168.38);
      expect(result.peakMonth).toEqual({
        month: 12,
        year: 2026,
        totalAmount: 580.4,
      });
    });

    it('skips non-card recurring transactions when filtered by creditCardId and handles empty state', async () => {
      prismaService.installment.groupBy
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await service.getCommitmentForecast(userId, {
        month: 12,
        year: 2026,
        creditCardId: cardOpen.id,
      });

      expect(prismaService.transaction.findMany).not.toHaveBeenCalled();
      expect(result.creditCardId).toBe(cardOpen.id);
      expect(result.totalCommitted).toBe(0);
      expect(result.peakMonth).toBeNull();
      expect(result.months).toHaveLength(6);
    });
  });
});
