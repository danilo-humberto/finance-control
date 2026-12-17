import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InstallmentStatus, Prisma, type CreditCard } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CreateCreditCardDto } from './dto/create-credit-card.dto';
import { UpdateCreditCardDto } from './dto/update-credit-card.dto';

export type CreditCardResponse = Omit<CreditCard, 'limitAmount' | 'userId'> & {
  limitAmount: number;
  usedLimit: number;
  availableLimit: number;
};

@Injectable()
export class CreditCardsService {
  constructor(private readonly prismaService: PrismaService) {}

  async create(
    userId: string,
    dto: CreateCreditCardDto,
  ): Promise<CreditCardResponse> {
    const creditCard = await this.prismaService.creditCard.create({
      data: {
        userId,
        name: dto.name,
        lastFourDigits: dto.lastFourDigits ?? null,
        limitAmount: dto.limitAmount,
        closingDay: dto.closingDay,
        dueDay: dto.dueDay,
        color: dto.color ?? null,
        isActive: dto.isActive ?? true,
      },
    });

    return this.mapCreditCard(creditCard, new Prisma.Decimal(0));
  }

  async findAll(userId: string): Promise<CreditCardResponse[]> {
    const [creditCards, openInstallmentsByCard] = await Promise.all([
      this.prismaService.creditCard.findMany({
        where: {
          userId,
        },
        orderBy: {
          createdAt: 'desc',
        },
      }),
      this.prismaService.installment.groupBy({
        by: ['creditCardId'],
        where: {
          userId,
          creditCardId: {
            not: null,
          },
          status: InstallmentStatus.OPEN,
        },
        _sum: {
          amount: true,
        },
      }),
    ]);

    const usedLimitMap = new Map<string, Prisma.Decimal>();
    for (const row of openInstallmentsByCard) {
      if (row.creditCardId) {
        usedLimitMap.set(
          row.creditCardId,
          row._sum.amount ?? new Prisma.Decimal(0),
        );
      }
    }

    return creditCards.map((creditCard) =>
      this.mapCreditCard(
        creditCard,
        usedLimitMap.get(creditCard.id) ?? new Prisma.Decimal(0),
      ),
    );
  }

  async findOne(userId: string, id: string): Promise<CreditCardResponse> {
    const [creditCard, openAggregate] = await Promise.all([
      this.findOwnedCreditCard(userId, id),
      this.prismaService.installment.aggregate({
        where: {
          userId,
          creditCardId: id,
          status: InstallmentStatus.OPEN,
        },
        _sum: {
          amount: true,
        },
      }),
    ]);

    if (!creditCard) {
      throw new NotFoundException('Credit card not found.');
    }

    return this.mapCreditCard(
      creditCard,
      openAggregate._sum.amount ?? new Prisma.Decimal(0),
    );
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCreditCardDto,
  ): Promise<CreditCardResponse> {
    const existing = await this.findOne(userId, id);

    const creditCard = await this.prismaService.creditCard.update({
      where: {
        id,
      },
      data: {
        name: dto.name,
        lastFourDigits: dto.lastFourDigits,
        limitAmount: dto.limitAmount,
        closingDay: dto.closingDay,
        dueDay: dto.dueDay,
        color: dto.color,
        isActive: dto.isActive,
      },
    });

    return this.mapCreditCard(creditCard, new Prisma.Decimal(existing.usedLimit));
  }

  async remove(userId: string, id: string): Promise<CreditCardResponse> {
    await this.findOne(userId, id);

    const [transactionsCount, installmentsCount, recurringCount] =
      await Promise.all([
        this.prismaService.transaction.count({
          where: { userId, creditCardId: id },
        }),
        this.prismaService.installment.count({
          where: { userId, creditCardId: id },
        }),
        this.prismaService.recurringTransaction.count({
          where: { userId, creditCardId: id },
        }),
      ]);

    if (transactionsCount > 0 || installmentsCount > 0 || recurringCount > 0) {
      throw new ConflictException(
        'Credit card cannot be deleted because it has linked transactions, installments or recurring transactions. Deactivate the card instead.',
      );
    }

    const creditCard = await this.prismaService.creditCard.delete({
      where: {
        id,
      },
    });

    return this.mapCreditCard(creditCard, new Prisma.Decimal(0));
  }

  private findOwnedCreditCard(
    userId: string,
    id: string,
  ): Promise<CreditCard | null> {
    return this.prismaService.creditCard.findFirst({
      where: {
        id,
        userId,
      },
    });
  }

  private mapCreditCard(
    creditCard: CreditCard,
    usedLimitDecimal: Prisma.Decimal,
  ): CreditCardResponse {
    const limitDecimal = creditCard.limitAmount;
    const roundedUsed = usedLimitDecimal.toDecimalPlaces(
      2,
      Prisma.Decimal.ROUND_HALF_UP,
    );
    const availableDecimal = limitDecimal
      .minus(roundedUsed)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

    return {
      id: creditCard.id,
      name: creditCard.name,
      lastFourDigits: creditCard.lastFourDigits,
      limitAmount: limitDecimal.toNumber(),
      usedLimit: roundedUsed.toNumber(),
      availableLimit: availableDecimal.toNumber(),
      closingDay: creditCard.closingDay,
      dueDay: creditCard.dueDay,
      color: creditCard.color,
      isActive: creditCard.isActive,
      createdAt: creditCard.createdAt,
      updatedAt: creditCard.updatedAt,
    };
  }
}
