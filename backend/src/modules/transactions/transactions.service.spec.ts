import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  CategoryType,
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  TransactionType,
  type Category,
  type CreditCard,
  type Installment,
  type Transaction,
} from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import { TransactionsService } from './transactions.service';

type NestedInstallmentCreate = {
  amount: Prisma.Decimal;
  installmentNumber: number;
  totalInstallments: number;
  invoiceMonth: number;
  invoiceYear: number;
  status: InstallmentStatus;
};

type TransactionCreateArgs = {
  data: {
    userId: string;
    creditCardId: string | null;
    categoryId: string;
    subcategoryId?: string | null;
    description: string;
    amount: Prisma.Decimal;
    transactionType: TransactionType;
    paymentMethod: PaymentMethod;
    purchaseDate: Date;
    installmentsCount: number;
    invoiceStartMonth: number | null;
    invoiceStartYear: number | null;
    notes: string | null;
    installments?: {
      create: NestedInstallmentCreate[];
    };
  };
  include: unknown;
};

function firstMockArg<T>(mock: jest.Mock): T {
  const calls = mock.mock.calls as unknown[][];
  const firstCall = calls[0];

  if (!firstCall) {
    throw new Error('Expected mock to have been called.');
  }

  return firstCall[0] as T;
}

describe('TransactionsService', () => {
  let prismaService: {
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
    category: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
    };
    creditCard: {
      findFirst: jest.Mock;
    };
    installment: {
      findMany: jest.Mock;
    };
    transaction: {
      count: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      groupBy: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };
  let service: TransactionsService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const categoryId = '22222222-2222-4222-8222-222222222222';
  const creditCardId = '33333333-3333-4333-8333-333333333333';
  const transactionId = '44444444-4444-4444-8444-444444444444';
  const purchaseDate = new Date('2026-06-23T00:00:00.000Z');
  const now = new Date('2026-06-23T12:00:00.000Z');

  const category: Category = {
    id: categoryId,
    userId,
    name: 'Mercado',
    icon: 'shopping-cart',
    color: '#22c55e',
    type: CategoryType.EXPENSE,
    parentId: null,
    createdAt: now,
    updatedAt: now,
  };

  const creditCard: CreditCard = {
    id: creditCardId,
    userId,
    name: 'Nubank',
    lastFourDigits: '1234',
    limitAmount: new Prisma.Decimal(1500),
    closingDay: 10,
    dueDay: 17,
    color: '#8b5cf6',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const transaction: Transaction = {
    id: transactionId,
    userId,
    creditCardId,
    categoryId,
    subcategoryId: null,
    recurringTransactionId: null,
    description: 'Mercado',
    amount: new Prisma.Decimal(100),
    transactionType: TransactionType.EXPENSE,
    paymentMethod: PaymentMethod.CREDIT_CARD,
    purchaseDate,
    installmentsCount: 3,
    invoiceStartMonth: 11,
    invoiceStartYear: 2026,
    notes: 'Compra mensal',
    createdAt: now,
    updatedAt: now,
  };

  const installments: Installment[] = [
    {
      id: '55555555-5555-4555-8555-555555555555',
      transactionId,
      userId,
      creditCardId,
      amount: new Prisma.Decimal(33.33),
      installmentNumber: 1,
      totalInstallments: 3,
      invoiceMonth: 11,
      invoiceYear: 2026,
      status: InstallmentStatus.OPEN,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '66666666-6666-4666-8666-666666666666',
      transactionId,
      userId,
      creditCardId,
      amount: new Prisma.Decimal(33.33),
      installmentNumber: 2,
      totalInstallments: 3,
      invoiceMonth: 12,
      invoiceYear: 2026,
      status: InstallmentStatus.OPEN,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: '77777777-7777-4777-8777-777777777777',
      transactionId,
      userId,
      creditCardId,
      amount: new Prisma.Decimal(33.34),
      installmentNumber: 3,
      totalInstallments: 3,
      invoiceMonth: 1,
      invoiceYear: 2027,
      status: InstallmentStatus.OPEN,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const transactionWithRelations = {
    ...transaction,
    category,
    subcategory: null,
    creditCard,
    installments,
  };
  const transactionIncludeExpectation = {
    category: true,
    subcategory: true,
    creditCard: true,
    installments: {
      orderBy: {
        installmentNumber: 'asc',
      },
    },
  };

  beforeEach(() => {
    prismaService = {
      $transaction: jest.fn((callback: (tx: typeof prismaService) => unknown) =>
        callback(prismaService),
      ),
      $queryRaw: jest.fn().mockResolvedValue([]),
      category: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      creditCard: {
        findFirst: jest.fn(),
      },
      installment: {
        findMany: jest.fn(),
      },
      transaction: {
        count: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        groupBy: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new TransactionsService(
      prismaService as unknown as PrismaService,
    );
  });

  it('creates a non-credit-card transaction without installments', async () => {
    const debitTransaction = {
      ...transaction,
      creditCardId: null,
      creditCard: null,
      paymentMethod: PaymentMethod.DEBIT,
      amount: new Prisma.Decimal(120.25),
      installmentsCount: 1,
      invoiceStartMonth: null,
      invoiceStartYear: null,
      installments: [],
      category,
      subcategory: null,
    };

    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.transaction.create.mockResolvedValue(debitTransaction);

    await expect(
      service.create(userId, {
        categoryId,
        description: 'Debito',
        amount: 120.25,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.DEBIT,
        purchaseDate,
      }),
    ).resolves.toMatchObject({
      amount: 120.25,
      creditCardId: null,
      installments: [],
    });

    expect(prismaService.creditCard.findFirst).not.toHaveBeenCalled();
    const createArgs = firstMockArg<TransactionCreateArgs>(
      prismaService.transaction.create,
    );

    expect(createArgs).toEqual({
      data: {
        userId,
        creditCardId: null,
        categoryId,
        subcategoryId: null,
        description: 'Debito',
        amount: createArgs.data.amount,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.DEBIT,
        purchaseDate,
        installmentsCount: 1,
        invoiceStartMonth: null,
        invoiceStartYear: null,
        notes: null,
        installments: undefined,
      },
      include: transactionIncludeExpectation,
    });
    expect(createArgs.data.amount).toBeInstanceOf(Prisma.Decimal);
    expect(createArgs.data.amount.toNumber()).toBe(120.25);
  });

  it('creates installments for credit-card transactions and adjusts rounding in the last installment', async () => {
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
    prismaService.transaction.create.mockResolvedValue(
      transactionWithRelations,
    );

    const result = await service.create(userId, {
      creditCardId,
      categoryId,
      description: transaction.description,
      amount: 100,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      purchaseDate,
      installmentsCount: 3,
      invoiceStartMonth: 11,
      invoiceStartYear: 2026,
      notes: transaction.notes ?? undefined,
    });

    const createArgs = firstMockArg<TransactionCreateArgs>(
      prismaService.transaction.create,
    );
    const nestedInstallments = createArgs.data.installments?.create;

    if (!nestedInstallments) {
      throw new Error('Expected credit-card transaction to create installments.');
    }

    expect(result.amount).toBe(100);
    expect(result).not.toHaveProperty('userId');
    expect(result.category).not.toHaveProperty('userId');
    expect(result.creditCard).not.toHaveProperty('userId');
    expect(result.installments[0]).not.toHaveProperty('userId');
    expect(result.creditCard?.limitAmount).toBe(1500);
    expect(
      result.installments.map((installment) => installment.amount),
    ).toEqual([33.33, 33.33, 33.34]);
    expect(
      nestedInstallments.map((installment) => installment.amount.toNumber()),
    ).toEqual([33.33, 33.33, 33.34]);
    expect(
      nestedInstallments.map((installment) => ({
        month: installment.invoiceMonth,
        year: installment.invoiceYear,
      })),
    ).toEqual([
      { month: 11, year: 2026 },
      { month: 12, year: 2026 },
      { month: 1, year: 2027 },
    ]);
  });

  it('creates transaction with valid subcategory belonging to the category', async () => {
    const subcategoryId = 'sub-id';
    prismaService.category.findFirst
      .mockResolvedValueOnce(category)
      .mockResolvedValueOnce({ id: subcategoryId, parentId: categoryId, userId });
    prismaService.transaction.create.mockResolvedValue({
      ...transactionWithRelations,
      subcategoryId,
    });

    await service.create(userId, {
      categoryId,
      subcategoryId,
      description: 'Mercado com subcategoria',
      amount: 50,
      transactionType: TransactionType.EXPENSE,
      paymentMethod: PaymentMethod.DEBIT,
      purchaseDate,
    });

    const createArgs = firstMockArg<TransactionCreateArgs>(
      prismaService.transaction.create,
    );
    expect(createArgs.data.subcategoryId).toBe(subcategoryId);
  });

  it('throws BadRequestException if subcategory does not belong to the selected category', async () => {
    const subcategoryId = 'sub-id';
    prismaService.category.findFirst
      .mockResolvedValueOnce(category)
      .mockResolvedValueOnce({ id: subcategoryId, parentId: 'different-parent-id', userId });

    await expect(
      service.create(userId, {
        categoryId,
        subcategoryId,
        description: 'Invalido',
        amount: 50,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.DEBIT,
        purchaseDate,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws bad request when a credit-card transaction misses invoice data', async () => {
    prismaService.category.findFirst.mockResolvedValue(category);

    await expect(
      service.create(userId, {
        creditCardId,
        categoryId,
        description: transaction.description,
        amount: 100,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        purchaseDate,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prismaService.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects income transactions paid by credit card before persistence', async () => {
    await expect(
      service.create(userId, {
        creditCardId,
        categoryId,
        description: 'Receita invalida',
        amount: 100,
        transactionType: TransactionType.INCOME,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        purchaseDate,
        invoiceStartMonth: 11,
        invoiceStartYear: 2026,
      }),
    ).rejects.toThrow(
      'Income transactions cannot use the credit card payment method.',
    );

    expect(prismaService.category.findFirst).not.toHaveBeenCalled();
    expect(prismaService.transaction.create).not.toHaveBeenCalled();
  });

  it('keeps not found behavior for credit cards not owned by the user', async () => {
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.creditCard.findFirst.mockResolvedValue(null);

    await expect(
      service.create(userId, {
        creditCardId,
        categoryId,
        description: transaction.description,
        amount: 100,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        purchaseDate,
        invoiceStartMonth: 11,
        invoiceStartYear: 2026,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prismaService.transaction.create).not.toHaveBeenCalled();
  });

  it('rejects creation with an inactive credit card', async () => {
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.creditCard.findFirst.mockResolvedValue({
      ...creditCard,
      isActive: false,
    });

    await expect(
      service.create(userId, {
        creditCardId,
        categoryId,
        description: transaction.description,
        amount: 100,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        purchaseDate,
        invoiceStartMonth: 11,
        invoiceStartYear: 2026,
      }),
    ).rejects.toThrow(
      'Inactive credit cards cannot be used for new or recalculated transactions.',
    );

    expect(prismaService.transaction.create).not.toHaveBeenCalled();
  });

  it('throws not found when the category does not belong to the user', async () => {
    prismaService.category.findFirst.mockResolvedValue(null);

    await expect(
      service.create(userId, {
        categoryId,
        description: transaction.description,
        amount: 100,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.DEBIT,
        purchaseDate,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prismaService.transaction.create).not.toHaveBeenCalled();
  });

  it('lists only transactions from the authenticated user with filters, summary and lightweight relations', async () => {
    const startDate = new Date('2026-06-01T00:00:00.000Z');
    const endDate = new Date('2026-06-30T00:00:00.000Z');

    prismaService.transaction.findMany.mockResolvedValue([
      transactionWithRelations,
    ]);
    prismaService.transaction.count.mockResolvedValue(1);
    prismaService.transaction.groupBy.mockResolvedValue([
      {
        transactionType: TransactionType.INCOME,
        _sum: { amount: new Prisma.Decimal('250.00') },
      },
      {
        transactionType: TransactionType.EXPENSE,
        _sum: { amount: new Prisma.Decimal('100.00') },
      },
    ]);

    await expect(
      service.findAll(userId, {
        categoryId,
        creditCardId,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        transactionType: TransactionType.EXPENSE,
        startDate,
        endDate,
        search: 'mercado',
      }),
    ).resolves.toEqual({
      items: [
        expect.objectContaining({
          id: transactionId,
          installments: [],
        }),
      ],
      meta: {
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
      summary: {
        income: 250,
        expense: 100,
        balance: 150,
      },
    });

    const expectedWhere = {
      userId,
      categoryId,
      subcategoryId: undefined,
      creditCardId,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      transactionType: TransactionType.EXPENSE,
      purchaseDate: {
        gte: startDate,
        lte: endDate,
      },
      OR: [
        { description: { contains: 'mercado', mode: 'insensitive' } },
        { notes: { contains: 'mercado', mode: 'insensitive' } },
        { category: { name: { contains: 'mercado', mode: 'insensitive' } } },
        {
          subcategory: { name: { contains: 'mercado', mode: 'insensitive' } },
        },
        { creditCard: { name: { contains: 'mercado', mode: 'insensitive' } } },
      ],
    };

    expect(prismaService.transaction.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });

    expect(prismaService.transaction.findMany).toHaveBeenCalledWith({
      where: expectedWhere,
      include: {
        category: true,
        subcategory: true,
        creditCard: true,
      },
      orderBy: [{ purchaseDate: 'desc' }, { createdAt: 'desc' }],
      skip: 0,
      take: 20,
    });

    expect(prismaService.transaction.groupBy).toHaveBeenCalledWith({
      by: ['transactionType'],
      where: expectedWhere,
      _sum: {
        amount: true,
      },
    });
  });

  it('hides future transactions by default and includes them when includeFuture is true', async () => {
    prismaService.transaction.findMany.mockResolvedValue([]);
    prismaService.transaction.count.mockResolvedValue(0);
    prismaService.transaction.groupBy.mockResolvedValue([]);

    await service.findAll(userId, {});
    const defaultCall = firstMockArg<{
      where: { purchaseDate?: { lte?: Date } };
    }>(prismaService.transaction.findMany);
    expect(defaultCall.where.purchaseDate?.lte).toBeInstanceOf(Date);

    prismaService.transaction.findMany.mockClear();
    await service.findAll(userId, { includeFuture: true });
    const futureCall = firstMockArg<{
      where: { purchaseDate?: { lte?: Date } };
    }>(prismaService.transaction.findMany);
    expect(futureCall.where.purchaseDate).toBeUndefined();
  });

  it('applies requested transaction pagination within filters', async () => {
    prismaService.transaction.findMany.mockResolvedValue([
      transactionWithRelations,
    ]);
    prismaService.transaction.count.mockResolvedValue(45);

    await expect(
      service.findAll(userId, {
        page: 3,
        limit: 10,
      }),
    ).resolves.toMatchObject({
      items: [
        {
          id: transactionId,
        },
      ],
      meta: {
        total: 45,
        page: 3,
        limit: 10,
        totalPages: 5,
      },
    });

    expect(prismaService.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 10,
      }),
    );
  });

  it('throws not found when the transaction does not belong to the user', async () => {
    prismaService.transaction.findFirst.mockResolvedValue(null);

    await expect(service.findOne(userId, transactionId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates only simple transaction fields', async () => {
    const updatedPurchaseDate = new Date('2026-06-24T00:00:00.000Z');

    prismaService.transaction.findFirst.mockResolvedValue(
      transactionWithRelations,
    );
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.transaction.update.mockResolvedValue({
      ...transactionWithRelations,
      description: 'Mercado atualizado',
      purchaseDate: updatedPurchaseDate,
    });

    await expect(
      service.update(userId, transactionId, {
        categoryId,
        description: 'Mercado atualizado',
        purchaseDate: updatedPurchaseDate,
        notes: 'Nova observacao',
      }),
    ).resolves.toMatchObject({
      description: 'Mercado atualizado',
      purchaseDate: updatedPurchaseDate,
    });

    const updateArgs = firstMockArg<{
      where: { id: string };
      data: {
        amount: Prisma.Decimal;
        categoryId: string;
        creditCardId: string | null;
        description?: string;
        installments?: unknown;
        installmentsCount: number;
        invoiceStartMonth: number | null;
        invoiceStartYear: number | null;
        notes?: string;
        paymentMethod: PaymentMethod;
        purchaseDate?: Date;
      };
      include: unknown;
    }>(prismaService.transaction.update);

    expect(updateArgs.where).toEqual({ id: transactionId });
    expect(updateArgs.include).toEqual(transactionIncludeExpectation);
    expect(updateArgs.data).toMatchObject({
      categoryId,
      creditCardId,
      description: 'Mercado atualizado',
      amount: transaction.amount,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      purchaseDate: updatedPurchaseDate,
      installmentsCount: transaction.installmentsCount,
      invoiceStartMonth: transaction.invoiceStartMonth,
      invoiceStartYear: transaction.invoiceStartYear,
      notes: 'Nova observacao',
    });
    expect(updateArgs.data.installments).toBeUndefined();
  });

  it('rejects changing only the type when the effective transaction is income paid by credit card', async () => {
    prismaService.transaction.findFirst.mockResolvedValue(
      transactionWithRelations,
    );

    await expect(
      service.update(userId, transactionId, {
        transactionType: TransactionType.INCOME,
      }),
    ).rejects.toThrow(
      'Income transactions cannot use the credit card payment method.',
    );

    expect(prismaService.creditCard.findFirst).not.toHaveBeenCalled();
    expect(prismaService.transaction.update).not.toHaveBeenCalled();
  });

  it('rejects changing only the payment method when the effective income would use credit card', async () => {
    prismaService.transaction.findFirst.mockResolvedValue({
      ...transactionWithRelations,
      creditCardId: null,
      creditCard: null,
      transactionType: TransactionType.INCOME,
      paymentMethod: PaymentMethod.DEBIT,
      installmentsCount: 1,
      invoiceStartMonth: null,
      invoiceStartYear: null,
      installments: [],
    });

    await expect(
      service.update(userId, transactionId, {
        paymentMethod: PaymentMethod.CREDIT_CARD,
      }),
    ).rejects.toThrow(
      'Income transactions cannot use the credit card payment method.',
    );

    expect(prismaService.creditCard.findFirst).not.toHaveBeenCalled();
    expect(prismaService.transaction.update).not.toHaveBeenCalled();
  });

  it('allows textual and category edits on historical purchases with an inactive card', async () => {
    const transactionWithInactiveCard = {
      ...transactionWithRelations,
      creditCard: {
        ...creditCard,
        isActive: false,
      },
    };

    prismaService.transaction.findFirst.mockResolvedValue(
      transactionWithInactiveCard,
    );
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.transaction.update.mockResolvedValue({
      ...transactionWithInactiveCard,
      description: 'Mercado corrigido',
      notes: 'Nota corrigida',
    });

    await expect(
      service.update(userId, transactionId, {
        categoryId,
        description: 'Mercado corrigido',
        notes: 'Nota corrigida',
      }),
    ).resolves.toMatchObject({
      description: 'Mercado corrigido',
      notes: 'Nota corrigida',
    });

    expect(prismaService.creditCard.findFirst).not.toHaveBeenCalled();
    const updateArgs = firstMockArg<{
      data: {
        installments?: unknown;
      };
    }>(prismaService.transaction.update);

    expect(updateArgs.data.installments).toBeUndefined();
  });

  it('rejects installment reconstruction when the effective credit card is inactive', async () => {
    prismaService.transaction.findFirst.mockResolvedValue({
      ...transactionWithRelations,
      creditCard: {
        ...creditCard,
        isActive: false,
      },
    });
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.creditCard.findFirst.mockResolvedValue({
      ...creditCard,
      isActive: false,
    });

    await expect(
      service.update(userId, transactionId, {
        amount: 120,
      }),
    ).rejects.toThrow(
      'Inactive credit cards cannot be used for new or recalculated transactions.',
    );

    expect(prismaService.creditCard.findFirst).toHaveBeenCalledWith({
      where: {
        id: creditCardId,
        userId,
      },
    });
    expect(prismaService.transaction.update).not.toHaveBeenCalled();
  });

  it('rejects installment reconstruction when the effective credit card is not owned by the user', async () => {
    prismaService.transaction.findFirst.mockResolvedValue(
      transactionWithRelations,
    );
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.creditCard.findFirst.mockResolvedValue(null);

    await expect(
      service.update(userId, transactionId, {
        creditCardId: '88888888-8888-4888-8888-888888888888',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prismaService.transaction.update).not.toHaveBeenCalled();
  });

  it('rebuilds installments when invoice-related transaction fields change', async () => {
    const updatedTransaction = {
      ...transactionWithRelations,
      amount: new Prisma.Decimal(240),
      installmentsCount: 2,
      invoiceStartMonth: 12,
      invoiceStartYear: 2026,
      installments: [
        {
          ...installments[0],
          amount: new Prisma.Decimal(120),
          installmentNumber: 1,
          totalInstallments: 2,
          invoiceMonth: 12,
          invoiceYear: 2026,
        },
        {
          ...installments[1],
          amount: new Prisma.Decimal(120),
          installmentNumber: 2,
          totalInstallments: 2,
          invoiceMonth: 1,
          invoiceYear: 2027,
        },
      ],
    };

    prismaService.transaction.findFirst.mockResolvedValue(
      transactionWithRelations,
    );
    prismaService.category.findFirst.mockResolvedValue(category);
    prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
    prismaService.installment.findMany.mockResolvedValue(installments);
    prismaService.transaction.update.mockResolvedValue(updatedTransaction);

    await expect(
      service.update(userId, transactionId, {
        amount: 240,
        categoryId,
        creditCardId,
        installmentsCount: 2,
        invoiceStartMonth: 12,
        invoiceStartYear: 2026,
        paymentMethod: PaymentMethod.CREDIT_CARD,
      }),
    ).resolves.toMatchObject({
      amount: 240,
      installmentsCount: 2,
    });

    const updateArgs = firstMockArg<{
      data: {
        installments?: {
          deleteMany: Record<string, never>;
          create: Array<{
            amount: Prisma.Decimal;
            installmentNumber: number;
            totalInstallments: number;
            invoiceMonth: number;
            invoiceYear: number;
          }>;
        };
      };
    }>(prismaService.transaction.update);

    expect(updateArgs.data.installments?.deleteMany).toEqual({});
    expect(updateArgs.data.installments?.create).toHaveLength(2);
    expect(updateArgs.data.installments?.create[0]).toMatchObject({
      installmentNumber: 1,
      totalInstallments: 2,
      invoiceMonth: 12,
      invoiceYear: 2026,
    });
    expect(
      updateArgs.data.installments?.create[0]?.amount.toNumber(),
    ).toBe(120);
  });

  it('blocks deleting a transaction that has paid installments', async () => {
    prismaService.transaction.findFirst.mockResolvedValue({
      ...transactionWithRelations,
      installments: [
        {
          ...installments[0],
          status: InstallmentStatus.PAID,
        },
      ],
    });

    await expect(service.remove(userId, transactionId)).rejects.toThrow(
      'Transactions with paid installments cannot be deleted.',
    );

    expect(prismaService.transaction.delete).not.toHaveBeenCalled();
  });

  it('rejects creating an expense transaction with an INCOME category', async () => {
    prismaService.category.findFirst.mockResolvedValue({
      ...category,
      type: CategoryType.INCOME,
    });

    await expect(
      service.create(userId, {
        categoryId,
        description: 'Teste incompatível',
        amount: 50,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.PIX,
        purchaseDate,
      }),
    ).rejects.toThrow('Category type must match transaction type.');
  });

  it('rejects using a subcategory as the main category', async () => {
    prismaService.category.findFirst.mockResolvedValue({
      ...category,
      parentId: 'parent-category-id',
    });

    await expect(
      service.create(userId, {
        categoryId,
        description: 'Subcategoria como principal',
        amount: 50,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: PaymentMethod.PIX,
        purchaseDate,
      }),
    ).rejects.toThrow('Subcategories cannot be used as the main category.');
  });

  it('deletes owned transactions and relies on Prisma cascade for installments', async () => {
    prismaService.transaction.findFirst.mockResolvedValue(
      transactionWithRelations,
    );
    prismaService.transaction.delete.mockResolvedValue(transaction);

    const deletedTransaction = await service.remove(userId, transactionId);

    expect(deletedTransaction.id).toBe(transactionId);
    expect(Array.isArray(deletedTransaction.installments)).toBe(true);

    expect(prismaService.transaction.delete).toHaveBeenCalledWith({
      where: {
        id: transactionId,
      },
    });
  });

  describe('getMonthlyExpensesByCategory', () => {
    it('aggregates non-credit-card expenses and credit card installments in the database for the requested month', async () => {
      const foodCategoryId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      const marketSubcategoryId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      const deliverySubcategoryId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
      const transportCategoryId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

      prismaService.transaction.groupBy.mockResolvedValue([
        {
          categoryId: foodCategoryId,
          subcategoryId: marketSubcategoryId,
          _sum: { amount: new Prisma.Decimal('150.25') },
        },
        {
          categoryId: foodCategoryId,
          subcategoryId: null,
          _sum: { amount: new Prisma.Decimal('49.75') },
        },
      ]);

      prismaService.$queryRaw.mockResolvedValue([
        {
          category_id: foodCategoryId,
          subcategory_id: deliverySubcategoryId,
          total_amount: new Prisma.Decimal('100.00'),
        },
        {
          category_id: transportCategoryId,
          subcategory_id: null,
          total_amount: new Prisma.Decimal('100.00'),
        },
      ]);

      prismaService.category.findMany.mockResolvedValue([
        {
          id: foodCategoryId,
          name: 'Alimentação',
          color: '#22c55e',
          icon: 'utensils',
        },
        {
          id: marketSubcategoryId,
          name: 'Mercado',
          color: '#16a34a',
          icon: 'shopping-cart',
        },
        {
          id: deliverySubcategoryId,
          name: 'Delivery',
          color: '#84cc16',
          icon: 'bike',
        },
        {
          id: transportCategoryId,
          name: 'Transporte',
          color: '#3b82f6',
          icon: 'car',
        },
      ]);

      const result = await service.getMonthlyExpensesByCategory(userId, {
        month: 12,
        year: 2026,
      });

      expect(prismaService.transaction.groupBy).toHaveBeenCalledWith({
        by: ['categoryId', 'subcategoryId'],
        where: {
          userId,
          transactionType: TransactionType.EXPENSE,
          paymentMethod: {
            not: PaymentMethod.CREDIT_CARD,
          },
          purchaseDate: {
            gte: new Date(Date.UTC(2026, 11, 1)),
            lt: new Date(Date.UTC(2026, 12, 1)),
          },
        },
        _sum: {
          amount: true,
        },
      });

      expect(prismaService.$queryRaw).toHaveBeenCalledTimes(1);

      expect(result).toEqual({
        month: 12,
        year: 2026,
        total: 400,
        categories: [
          {
            id: foodCategoryId,
            name: 'Alimentação',
            color: '#22c55e',
            icon: 'utensils',
            amount: 300,
            percentage: 75,
            subcategories: [
              {
                id: marketSubcategoryId,
                name: 'Mercado',
                color: '#16a34a',
                icon: 'shopping-cart',
                amount: 150.25,
                percentageOfCategory: 50.1,
                percentageOfMonth: 37.6,
                categoryId: foodCategoryId,
                categoryName: 'Alimentação',
              },
              {
                id: deliverySubcategoryId,
                name: 'Delivery',
                color: '#84cc16',
                icon: 'bike',
                amount: 100,
                percentageOfCategory: 33.3,
                percentageOfMonth: 25,
                categoryId: foodCategoryId,
                categoryName: 'Alimentação',
              },
              {
                id: null,
                name: 'Sem subcategoria',
                color: null,
                icon: null,
                amount: 49.75,
                percentageOfCategory: 16.6,
                percentageOfMonth: 12.4,
                categoryId: foodCategoryId,
                categoryName: 'Alimentação',
              },
            ],
          },
          {
            id: transportCategoryId,
            name: 'Transporte',
            color: '#3b82f6',
            icon: 'car',
            amount: 100,
            percentage: 25,
            subcategories: [
              {
                id: null,
                name: 'Sem subcategoria',
                color: null,
                icon: null,
                amount: 100,
                percentageOfCategory: 100,
                percentageOfMonth: 25,
                categoryId: transportCategoryId,
                categoryName: 'Transporte',
              },
            ],
          },
        ],
      });
    });

    it('returns empty categories and zero total when no expenses exist in the month', async () => {
      prismaService.transaction.groupBy.mockResolvedValue([]);
      prismaService.$queryRaw.mockResolvedValue([]);

      const result = await service.getMonthlyExpensesByCategory(userId, {
        month: 1,
        year: 2026,
      });

      expect(result).toEqual({
        month: 1,
        year: 2026,
        total: 0,
        categories: [],
      });
    });

    it('skips non-positive amounts and places uncategorized subcategories after named ones on ties', async () => {
      const catId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
      const subId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

      prismaService.transaction.groupBy.mockResolvedValue([
        {
          categoryId: catId,
          subcategoryId: null,
          _sum: { amount: new Prisma.Decimal('0') },
        },
        {
          categoryId: catId,
          subcategoryId: null,
          _sum: { amount: new Prisma.Decimal('50.00') },
        },
      ]);
      prismaService.$queryRaw.mockResolvedValue([
        {
          category_id: catId,
          subcategory_id: subId,
          total_amount: new Prisma.Decimal('50.00'),
        },
      ]);
      prismaService.category.findMany.mockResolvedValue([
        { id: catId, name: 'Lazer', color: null, icon: null },
        { id: subId, name: 'Zumba', color: null, icon: null },
      ]);

      const result = await service.getMonthlyExpensesByCategory(userId, {
        month: 5,
        year: 2026,
      });

      expect(result.total).toBe(100);
      expect(result.categories[0]?.subcategories.map((s) => s.id)).toEqual([
        subId,
        null,
      ]);
    });
  });
});
