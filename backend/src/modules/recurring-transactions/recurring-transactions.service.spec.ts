import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  CategoryType,
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  TransactionType,
  type Category,
  type CreditCard,
  type RecurringTransaction,
} from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import { RecurringTransactionsService } from './recurring-transactions.service';

describe('RecurringTransactionsService', () => {
  let prismaService: {
    $transaction: jest.Mock;
    category: {
      findFirst: jest.Mock;
    };
    creditCard: {
      findFirst: jest.Mock;
    };
    recurringTransaction: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    transaction: {
      create: jest.Mock;
      createMany: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
      count: jest.Mock;
    };
    installment: {
      createMany: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let service: RecurringTransactionsService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const categoryId = '22222222-2222-4222-8222-222222222222';
  const creditCardId = '33333333-3333-4333-8333-333333333333';
  const recurringId = '44444444-4444-4444-8444-444444444444';
  const now = new Date('2026-06-01T12:00:00.000Z');

  const category: Category = {
    id: categoryId,
    userId,
    name: 'Streaming',
    icon: 'clapperboard',
    color: '#ef4444',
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

  const recurringTransaction: RecurringTransaction = {
    id: recurringId,
    userId,
    creditCardId,
    categoryId,
    subcategoryId: null,
    description: 'Netflix',
    amount: new Prisma.Decimal(55.9),
    transactionType: TransactionType.EXPENSE,
    paymentMethod: PaymentMethod.CREDIT_CARD,
    billingDay: 15,
    startDate: new Date('2026-06-15T00:00:00.000Z'),
    endDate: null,
    isActive: true,
    canceledAt: null,
    notes: 'Plano padrão',
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    prismaService = {
      $transaction: jest.fn((callback: (tx: typeof prismaService) => unknown) =>
        callback(prismaService),
      ),
      category: {
        findFirst: jest.fn(),
      },
      creditCard: {
        findFirst: jest.fn(),
      },
      recurringTransaction: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      transaction: {
        create: jest.fn(),
        createMany: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
        count: jest.fn(),
      },
      installment: {
        createMany: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    service = new RecurringTransactionsService(
      prismaService as unknown as PrismaService,
    );
  });

  describe('create', () => {
    it('creates a recurring transaction and materializes 12 months of occurrences in batch', async () => {
      prismaService.category.findFirst.mockResolvedValue(category);
      prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
      prismaService.recurringTransaction.create.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });
      prismaService.transaction.findMany
        .mockResolvedValueOnce([])
        .mockImplementationOnce(({ where }: { where: { id: { in: string[] } } }) =>
          Promise.resolve(where.id.in.map((id) => ({ id }))),
        );
      prismaService.transaction.createMany.mockResolvedValue({ count: 12 });
      prismaService.installment.createMany.mockResolvedValue({ count: 12 });

      const result = await service.create(userId, {
        categoryId,
        creditCardId,
        description: 'Netflix',
        amount: 55.9,
        billingDay: 15,
        startDate: new Date('2026-06-15T00:00:00.000Z'),
        paymentMethod: PaymentMethod.CREDIT_CARD,
        transactionType: TransactionType.EXPENSE,
      });

      expect(result.id).toBe(recurringId);
      expect(result.amount).toBe(55.9);
      expect(prismaService.transaction.createMany).toHaveBeenCalledTimes(1);
      const createManyCalls = prismaService.transaction.createMany.mock
        .calls as Array<[{ data: unknown[] }]>;
      const createManyPayload = createManyCalls[0][0];
      expect(createManyPayload.data).toHaveLength(12);
      expect(prismaService.installment.createMany).toHaveBeenCalledTimes(1);
    });

    it('rejects INCOME recurring transaction with CREDIT_CARD', async () => {
      await expect(
        service.create(userId, {
          categoryId,
          creditCardId,
          description: 'Salário',
          amount: 5000,
          billingDay: 5,
          startDate: new Date('2026-06-05T00:00:00.000Z'),
          paymentMethod: PaymentMethod.CREDIT_CARD,
          transactionType: TransactionType.INCOME,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects endDate earlier than startDate', async () => {
      await expect(
        service.create(userId, {
          categoryId,
          description: 'Academia',
          amount: 120,
          billingDay: 10,
          startDate: new Date('2026-06-10T00:00:00.000Z'),
          endDate: new Date('2026-05-10T00:00:00.000Z'),
          paymentMethod: PaymentMethod.PIX,
          transactionType: TransactionType.EXPENSE,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects inactive credit card in recurring transaction', async () => {
      prismaService.category.findFirst.mockResolvedValue(category);
      prismaService.creditCard.findFirst.mockResolvedValue({
        ...creditCard,
        isActive: false,
      });

      await expect(
        service.create(userId, {
          categoryId,
          creditCardId,
          description: 'Netflix',
          amount: 55.9,
          billingDay: 15,
          startDate: new Date('2026-06-15T00:00:00.000Z'),
          paymentMethod: PaymentMethod.CREDIT_CARD,
          transactionType: TransactionType.EXPENSE,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException if creditCardId is missing for credit card payment', async () => {
      prismaService.category.findFirst.mockResolvedValue(category);

      await expect(
        service.create(userId, {
          categoryId,
          description: 'Netflix',
          amount: 55.9,
          billingDay: 15,
          startDate: new Date('2026-06-15T00:00:00.000Z'),
          paymentMethod: PaymentMethod.CREDIT_CARD,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException if category does not belong to user', async () => {
      prismaService.category.findFirst.mockResolvedValue(null);

      await expect(
        service.create(userId, {
          categoryId,
          description: 'Netflix',
          amount: 55.9,
          billingDay: 15,
          startDate: new Date('2026-06-15T00:00:00.000Z'),
          paymentMethod: PaymentMethod.PIX,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('returns recurring transactions filtered by active status', async () => {
      prismaService.recurringTransaction.findMany.mockResolvedValue([
        {
          ...recurringTransaction,
          category,
          creditCard,
        },
      ]);

      const result = await service.findAll(userId, { isActive: true });

      expect(result).toHaveLength(1);
      expect(result[0].description).toBe('Netflix');
      expect(prismaService.recurringTransaction.findMany).toHaveBeenCalledWith({
        where: {
          userId,
          isActive: true,
          creditCardId: undefined,
          categoryId: undefined,
          subcategoryId: undefined,
        },
        include: {
          category: true,
          subcategory: true,
          creditCard: true,
        },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      });
    });
  });

  describe('findOne', () => {
    it('returns a single recurring transaction', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });

      const result = await service.findOne(userId, recurringId);

      expect(result.id).toBe(recurringId);
      expect(result.description).toBe('Netflix');
    });

    it('throws NotFoundException if recurring transaction does not exist', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue(null);

      await expect(service.findOne(userId, recurringId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates recurring transaction and propagates amount and description to open occurrences in batch', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });
      prismaService.category.findFirst.mockResolvedValue(category);
      prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
      prismaService.recurringTransaction.update.mockResolvedValue({
        ...recurringTransaction,
        amount: new Prisma.Decimal(65.9),
        description: 'Netflix 4K',
        category,
        creditCard,
      });
      // Mock future transactions
      prismaService.transaction.findMany.mockResolvedValue([
        {
          id: 'tx-future',
          invoiceStartYear: 2029,
          invoiceStartMonth: 12,
          installments: [{ status: InstallmentStatus.OPEN }],
        },
      ]);
      prismaService.transaction.updateMany.mockResolvedValue({ count: 1 });
      prismaService.installment.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.update(userId, recurringId, {
        amount: 65.9,
        description: 'Netflix 4K',
      });

      expect(result.amount).toBe(65.9);
      expect(result.description).toBe('Netflix 4K');
      expect(prismaService.transaction.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['tx-future'] } },
        data: {
          description: 'Netflix 4K',
          amount: new Prisma.Decimal(65.9),
        },
      });
      expect(prismaService.installment.updateMany).toHaveBeenCalled();
    });

    it('clears creditCardId when changing paymentMethod from CREDIT_CARD to PIX', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });
      prismaService.category.findFirst.mockResolvedValue(category);
      prismaService.recurringTransaction.update.mockResolvedValue({
        ...recurringTransaction,
        paymentMethod: PaymentMethod.PIX,
        creditCardId: null,
        category,
        creditCard: null,
      });
      prismaService.transaction.findMany.mockResolvedValue([]);
      prismaService.transaction.createMany.mockResolvedValue({ count: 12 });

      const result = await service.update(userId, recurringId, {
        paymentMethod: PaymentMethod.PIX,
      });

      expect(result.creditCardId).toBeNull();
      const updateCalls = prismaService.recurringTransaction.update.mock
        .calls as Array<
        [{ data: { creditCardId?: string | null; paymentMethod?: PaymentMethod } }]
      >;
      expect(updateCalls[0][0].data).toMatchObject({
        creditCardId: null,
        paymentMethod: PaymentMethod.PIX,
      });
    });
  });

  describe('remove', () => {
    const futureTransaction = {
      id: 'tx-future',
      invoiceStartYear: 2029,
      invoiceStartMonth: 12,
      installments: [{ status: InstallmentStatus.OPEN }],
    };

    const currentTransaction = {
      id: 'tx-current',
      invoiceStartYear: 2026,
      invoiceStartMonth: 6,
      installments: [{ status: InstallmentStatus.OPEN }],
    };

    const pastTransaction = {
      id: 'tx-past',
      invoiceStartYear: 2026,
      invoiceStartMonth: 5,
      installments: [{ status: InstallmentStatus.OPEN }],
    };

    it('keeps current month and deletes only future open transactions when includeCurrentMonth is false', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });

      prismaService.transaction.findMany.mockResolvedValue([
        pastTransaction,
        currentTransaction,
        futureTransaction,
      ]);
      prismaService.transaction.deleteMany.mockResolvedValue({ count: 1 });
      prismaService.transaction.updateMany.mockResolvedValue({ count: 2 });
      prismaService.recurringTransaction.delete.mockResolvedValue(
        recurringTransaction,
      );

      // Current date is 2026-06-01, closing day is 10 -> current cycle is month 6
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-06-01T12:00:00.000Z'));

      await service.remove(userId, recurringId, { includeCurrentMonth: false });

      // Only future transaction should be deleted
      expect(prismaService.transaction.deleteMany).toHaveBeenCalledWith({
        where: {
          id: { in: ['tx-future'] },
        },
      });

      jest.useRealTimers();
    });

    it('deletes current month when includeCurrentMonth is true and installment is OPEN', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });

      prismaService.transaction.findMany.mockResolvedValue([
        pastTransaction,
        currentTransaction,
        futureTransaction,
      ]);
      prismaService.transaction.deleteMany.mockResolvedValue({ count: 2 });
      prismaService.transaction.updateMany.mockResolvedValue({ count: 1 });
      prismaService.recurringTransaction.delete.mockResolvedValue(
        recurringTransaction,
      );

      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-06-01T12:00:00.000Z'));

      await service.remove(userId, recurringId, { includeCurrentMonth: true });

      // Both current and future should be deleted
      expect(prismaService.transaction.deleteMany).toHaveBeenCalledWith({
        where: {
          id: { in: ['tx-current', 'tx-future'] },
        },
      });

      jest.useRealTimers();
    });

    it('throws BadRequestException if includeCurrentMonth is true but current month installment is PAID', async () => {
      prismaService.recurringTransaction.findFirst.mockResolvedValue({
        ...recurringTransaction,
        category,
        creditCard,
      });

      const paidCurrentTransaction = {
        id: 'tx-current',
        invoiceStartYear: 2026,
        invoiceStartMonth: 6,
        installments: [{ status: InstallmentStatus.PAID }],
      };

      prismaService.transaction.findMany.mockResolvedValue([
        paidCurrentTransaction,
      ]);

      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-06-01T12:00:00.000Z'));

      await expect(
        service.remove(userId, recurringId, { includeCurrentMonth: true }),
      ).rejects.toThrow(BadRequestException);

      jest.useRealTimers();
    });
  });
});
