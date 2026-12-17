import { InstallmentStatus, Prisma } from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import type {
  CreditCardResponse,
  CreditCardsService,
} from '../credit-cards/credit-cards.service';
import type { TransactionsService } from '../transactions/transactions.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let prismaService: {
    transaction: {
      aggregate: jest.Mock;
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

    service = new DashboardService(
      prismaService as unknown as PrismaService,
      creditCardsService as unknown as CreditCardsService,
      transactionsService as unknown as TransactionsService,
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
});
