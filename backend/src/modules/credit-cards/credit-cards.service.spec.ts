import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, type CreditCard } from '@prisma/client';

import {
  addMonths,
  getCurrentCycleMonthYear,
} from '../../common/date/business-date.util';
import type { PrismaService } from '../../prisma/prisma.service';
import { CreditCardsService } from './credit-cards.service';

describe('CreditCardsService', () => {
  let prismaService: {
    creditCard: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    transaction: {
      count: jest.Mock;
    };
    installment: {
      count: jest.Mock;
      groupBy: jest.Mock;
      aggregate: jest.Mock;
    };
    recurringTransaction: {
      count: jest.Mock;
    };
  };
  let service: CreditCardsService;

  const userId = 'user-id';
  const creditCard: CreditCard = {
    id: 'credit-card-id',
    userId,
    name: 'Nubank',
    lastFourDigits: '1234',
    limitAmount: new Prisma.Decimal(1500),
    closingDay: 10,
    dueDay: 17,
    color: '#820ad1',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const creditCardResponse = {
    id: creditCard.id,
    name: creditCard.name,
    lastFourDigits: creditCard.lastFourDigits,
    limitAmount: 1500,
    usedLimit: 0,
    availableLimit: 1500,
    closingDay: creditCard.closingDay,
    dueDay: creditCard.dueDay,
    color: creditCard.color,
    isActive: creditCard.isActive,
    createdAt: creditCard.createdAt,
    updatedAt: creditCard.updatedAt,
  };

  beforeEach(() => {
    prismaService = {
      creditCard: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      transaction: {
        count: jest.fn().mockResolvedValue(0),
      },
      installment: {
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
      },
      recurringTransaction: {
        count: jest.fn().mockResolvedValue(0),
      },
    };
    service = new CreditCardsService(
      prismaService as unknown as PrismaService,
    );
  });

  it('creates a credit card using the authenticated user id', async () => {
    prismaService.creditCard.create.mockResolvedValue(creditCard);

    await expect(
      service.create(userId, {
        name: creditCard.name,
        lastFourDigits: creditCard.lastFourDigits ?? undefined,
        limitAmount: 1500,
        closingDay: creditCard.closingDay,
        dueDay: creditCard.dueDay,
        color: creditCard.color ?? undefined,
      }),
    ).resolves.toEqual(creditCardResponse);

    expect(prismaService.creditCard.create).toHaveBeenCalledWith({
      data: {
        userId,
        name: creditCard.name,
        lastFourDigits: creditCard.lastFourDigits,
        limitAmount: 1500,
        closingDay: creditCard.closingDay,
        dueDay: creditCard.dueDay,
        color: creditCard.color,
        isActive: true,
      },
    });
  });

  it('lists only credit cards from the authenticated user with real used and available limits excluding future recurring installments', async () => {
    const currentCycle = getCurrentCycleMonthYear(creditCard);
    const nextCycle = addMonths(currentCycle, 1);

    prismaService.creditCard.findMany.mockResolvedValue([creditCard]);
    prismaService.installment.groupBy
      .mockResolvedValueOnce([
        {
          creditCardId: creditCard.id,
          _sum: {
            amount: new Prisma.Decimal('325.55'),
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          creditCardId: creditCard.id,
          invoiceYear: currentCycle.year,
          invoiceMonth: currentCycle.month,
          _sum: {
            amount: new Prisma.Decimal('100.00'),
          },
        },
        {
          creditCardId: creditCard.id,
          invoiceYear: nextCycle.year,
          invoiceMonth: nextCycle.month,
          _sum: {
            amount: new Prisma.Decimal('999.00'),
          },
        },
      ]);

    await expect(service.findAll(userId)).resolves.toEqual([
      {
        ...creditCardResponse,
        usedLimit: 425.55,
        availableLimit: 1074.45,
      },
    ]);

    expect(prismaService.creditCard.findMany).toHaveBeenCalledWith({
      where: {
        userId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
    expect(prismaService.installment.groupBy).toHaveBeenNthCalledWith(1, {
      by: ['creditCardId'],
      where: {
        userId,
        creditCardId: {
          in: [creditCard.id],
        },
        status: 'OPEN',
        transaction: {
          recurringTransactionId: null,
        },
      },
      _sum: {
        amount: true,
      },
    });
    expect(prismaService.installment.groupBy).toHaveBeenNthCalledWith(2, {
      by: ['creditCardId', 'invoiceYear', 'invoiceMonth'],
      where: {
        userId,
        creditCardId: {
          in: [creditCard.id],
        },
        status: 'OPEN',
        transaction: {
          recurringTransactionId: {
            not: null,
          },
        },
      },
      _sum: {
        amount: true,
      },
    });
  });

  it('computes usedLimit in findOne excluding future recurring installments beyond the current cycle', async () => {
    const currentCycle = getCurrentCycleMonthYear(creditCard);
    prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
    prismaService.installment.aggregate.mockResolvedValue({
      _sum: {
        amount: new Prisma.Decimal('250.00'),
      },
    });

    await expect(service.findOne(userId, creditCard.id)).resolves.toEqual({
      ...creditCardResponse,
      usedLimit: 250,
      availableLimit: 1250,
    });

    expect(prismaService.installment.aggregate).toHaveBeenCalledWith({
      where: {
        userId,
        creditCardId: creditCard.id,
        status: 'OPEN',
        OR: [
          {
            transaction: {
              recurringTransactionId: null,
            },
          },
          {
            transaction: {
              recurringTransactionId: {
                not: null,
              },
            },
            OR: [
              { invoiceYear: { lt: currentCycle.year } },
              {
                invoiceYear: currentCycle.year,
                invoiceMonth: { lte: currentCycle.month },
              },
            ],
          },
        ],
      },
      _sum: {
        amount: true,
      },
    });
  });

  it('throws not found when the credit card does not belong to the user', async () => {
    prismaService.creditCard.findFirst.mockResolvedValue(null);

    await expect(service.findOne(userId, creditCard.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(prismaService.creditCard.findFirst).toHaveBeenCalledWith({
      where: {
        id: creditCard.id,
        userId,
      },
    });
  });

  it('updates only credit cards owned by the authenticated user', async () => {
    prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
    prismaService.creditCard.update.mockResolvedValue({
      ...creditCard,
      name: 'Inter',
    });

    const updatedCreditCard = await service.update(userId, creditCard.id, {
      name: 'Inter',
    });

    expect(updatedCreditCard).toMatchObject({
      name: 'Inter',
    });
    expect(updatedCreditCard).not.toHaveProperty('userId');

    expect(prismaService.creditCard.update).toHaveBeenCalledWith({
      where: {
        id: creditCard.id,
      },
      data: {
        name: 'Inter',
        lastFourDigits: undefined,
        limitAmount: undefined,
        closingDay: undefined,
        dueDay: undefined,
        color: undefined,
        isActive: undefined,
      },
    });
  });

  it('deletes only credit cards owned by the authenticated user when unlinked', async () => {
    prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
    prismaService.creditCard.delete.mockResolvedValue(creditCard);

    await expect(service.remove(userId, creditCard.id)).resolves.toEqual(
      creditCardResponse,
    );

    expect(prismaService.creditCard.delete).toHaveBeenCalledWith({
      where: {
        id: creditCard.id,
      },
    });
  });

  it('throws ConflictException when deleting a credit card with linked records', async () => {
    prismaService.creditCard.findFirst.mockResolvedValue(creditCard);
    prismaService.transaction.count.mockResolvedValue(2);

    await expect(service.remove(userId, creditCard.id)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(prismaService.creditCard.delete).not.toHaveBeenCalled();
  });
});
