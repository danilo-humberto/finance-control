import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  TransactionType,
} from '@prisma/client';

import { getBusinessDateParts } from '../../common/date/business-date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { RecurringTransactionsService } from '../recurring-transactions/recurring-transactions.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { QueryMonthlyExpensesByCategoryDto } from './dto/query-monthly-expenses-by-category.dto';
import { QueryTransactionsDto } from './dto/query-transactions.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { queryMonthlyExpensesByCategory } from './transactions-analytics.helper';
import {
  buildInstallments,
  decimalToRoundedNumber,
  mapTransaction,
  mapTransactionListItem,
  shouldRebuildInstallments,
  toMoneyDecimal,
} from './transactions.mapper';
import {
  TRANSACTION_DETAIL_INCLUDE,
  TRANSACTION_LIST_INCLUDE,
  type MonthlyExpensesByCategoryResponse,
  type PaginatedTransactionsResponse,
  type TransactionResponse,
  type TransactionWithRelations,
} from './transactions.types';

export type {
  MonthlyCategoryExpenseResponse,
  MonthlyExpensesByCategoryResponse,
  MonthlySubcategoryExpenseResponse,
  PaginatedTransactionsResponse,
  TransactionResponse,
  TransactionsSummaryResponse,
} from './transactions.types';

@Injectable()
export class TransactionsService {
  private readonly transactionListInclude = TRANSACTION_LIST_INCLUDE;
  private readonly transactionInclude = TRANSACTION_DETAIL_INCLUDE;

  constructor(
    private readonly prismaService: PrismaService,
    @Optional()
    private readonly recurringTransactionsService?: RecurringTransactionsService,
  ) {}

  async create(
    userId: string,
    dto: CreateTransactionDto,
  ): Promise<TransactionResponse> {
    this.ensureCreditCardIsUsedOnlyForExpenses(
      dto.transactionType,
      dto.paymentMethod,
    );
    await this.ensureCategoryMatchesTransaction(
      userId,
      dto.categoryId,
      dto.transactionType,
    );

    if (dto.subcategoryId) {
      await this.ensureSubcategoryBelongsToCategory(
        userId,
        dto.categoryId,
        dto.subcategoryId,
      );
    }

    const amount = toMoneyDecimal(dto.amount);
    const isCreditCard = dto.paymentMethod === PaymentMethod.CREDIT_CARD;
    const installmentsCount = isCreditCard ? (dto.installmentsCount ?? 1) : 1;
    let creditCardId: string | null = null;
    let invoiceStartMonth: number | null = null;
    let invoiceStartYear: number | null = null;

    if (isCreditCard) {
      if (
        !dto.creditCardId ||
        dto.invoiceStartMonth === undefined ||
        dto.invoiceStartYear === undefined
      ) {
        throw new BadRequestException(
          'Credit card transactions require creditCardId, invoiceStartMonth and invoiceStartYear.',
        );
      }

      await this.ensureActiveCreditCardBelongsToUser(userId, dto.creditCardId);
      creditCardId = dto.creditCardId;
      invoiceStartMonth = dto.invoiceStartMonth;
      invoiceStartYear = dto.invoiceStartYear;
    }

    const transaction = await this.prismaService.transaction.create({
      data: {
        userId,
        creditCardId,
        categoryId: dto.categoryId,
        subcategoryId: dto.subcategoryId ?? null,
        description: dto.description,
        amount,
        transactionType: dto.transactionType,
        paymentMethod: dto.paymentMethod,
        purchaseDate: dto.purchaseDate,
        installmentsCount,
        invoiceStartMonth,
        invoiceStartYear,
        notes: dto.notes ?? null,
        installments:
          isCreditCard &&
          creditCardId !== null &&
          invoiceStartMonth !== null &&
          invoiceStartYear !== null
            ? {
                create: buildInstallments({
                  userId,
                  creditCardId,
                  amount,
                  installmentsCount,
                  invoiceStartMonth,
                  invoiceStartYear,
                }),
              }
            : undefined,
      },
      include: this.transactionInclude,
    });

    return mapTransaction(transaction);
  }

  async findAll(
    userId: string,
    query: QueryTransactionsDto,
  ): Promise<PaginatedTransactionsResponse> {
    const today = getBusinessDateParts();

    if (query.endDate) {
      await this.recurringTransactionsService?.ensureMaterializedThrough(
        userId,
        query.endDate.getUTCFullYear(),
        query.endDate.getUTCMonth() + 1,
      );
    } else {
      await this.recurringTransactionsService?.ensureMaterializedThrough(
        userId,
        today.year,
        today.month,
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where: Prisma.TransactionWhereInput = {
      userId,
      categoryId: query.categoryId,
      subcategoryId: query.subcategoryId,
      creditCardId: query.creditCardId,
      paymentMethod: query.paymentMethod,
      transactionType: query.transactionType,
    };

    const effectiveEndDate =
      query.endDate ??
      (query.includeFuture
        ? undefined
        : new Date(Date.UTC(today.year, today.month - 1, today.day, 23, 59, 59, 999)));

    if (query.startDate || effectiveEndDate) {
      where.purchaseDate = {
        gte: query.startDate,
        lte: effectiveEndDate,
      };
    }

    const normalizedSearch = query.search?.trim();
    if (normalizedSearch) {
      where.OR = [
        { description: { contains: normalizedSearch, mode: 'insensitive' } },
        { notes: { contains: normalizedSearch, mode: 'insensitive' } },
        {
          category: {
            name: { contains: normalizedSearch, mode: 'insensitive' },
          },
        },
        {
          subcategory: {
            name: { contains: normalizedSearch, mode: 'insensitive' },
          },
        },
        {
          creditCard: {
            name: { contains: normalizedSearch, mode: 'insensitive' },
          },
        },
      ];
    }

    const [total, transactions, groupedTotals] = await Promise.all([
      this.prismaService.transaction.count({
        where,
      }),
      this.prismaService.transaction.findMany({
        where,
        include: this.transactionListInclude,
        orderBy: [{ purchaseDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prismaService.transaction.groupBy({
        by: ['transactionType'],
        where,
        _sum: {
          amount: true,
        },
      }),
    ]);

    let incomeDecimal = new Prisma.Decimal(0);
    let expenseDecimal = new Prisma.Decimal(0);

    for (const row of groupedTotals) {
      const sum = row._sum.amount ?? new Prisma.Decimal(0);
      if (row.transactionType === TransactionType.INCOME) {
        incomeDecimal = incomeDecimal.plus(sum);
      } else if (row.transactionType === TransactionType.EXPENSE) {
        expenseDecimal = expenseDecimal.plus(sum);
      }
    }

    const balanceDecimal = incomeDecimal.minus(expenseDecimal);

    return {
      items: transactions.map((transaction) =>
        mapTransactionListItem(transaction),
      ),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        income: decimalToRoundedNumber(incomeDecimal),
        expense: decimalToRoundedNumber(expenseDecimal),
        balance: decimalToRoundedNumber(balanceDecimal),
      },
    };
  }

  async getMonthlyExpensesByCategory(
    userId: string,
    query: QueryMonthlyExpensesByCategoryDto,
  ): Promise<MonthlyExpensesByCategoryResponse> {
    const today = getBusinessDateParts();
    const month = query.month ?? today.month;
    const year = query.year ?? today.year;

    await this.recurringTransactionsService?.ensureMaterializedThrough(
      userId,
      year,
      month,
    );

    return queryMonthlyExpensesByCategory(
      this.prismaService,
      userId,
      month,
      year,
    );
  }

  async findOne(userId: string, id: string): Promise<TransactionResponse> {
    const transaction = await this.findOwnedTransaction(userId, id);

    if (!transaction) {
      throw new NotFoundException('Transaction not found.');
    }

    return mapTransaction(transaction);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<TransactionResponse> {
    const existingTransaction = await this.findOwnedTransaction(userId, id);

    if (!existingTransaction) {
      throw new NotFoundException('Transaction not found.');
    }

    const paymentMethod =
      dto.paymentMethod ?? existingTransaction.paymentMethod;
    const transactionType =
      dto.transactionType ?? existingTransaction.transactionType;
    this.ensureCreditCardIsUsedOnlyForExpenses(transactionType, paymentMethod);

    const effectiveCategoryId = dto.categoryId ?? existingTransaction.categoryId;

    await this.ensureCategoryMatchesTransaction(
      userId,
      effectiveCategoryId,
      transactionType,
    );

    let subcategoryId: string | null | undefined = undefined;

    if (dto.subcategoryId !== undefined) {
      if (dto.subcategoryId !== null) {
        await this.ensureSubcategoryBelongsToCategory(
          userId,
          effectiveCategoryId,
          dto.subcategoryId,
        );
        subcategoryId = dto.subcategoryId;
      } else {
        subcategoryId = null;
      }
    } else if (dto.categoryId && existingTransaction.subcategoryId) {
      const subcategory = await this.prismaService.category.findFirst({
        where: { id: existingTransaction.subcategoryId, userId },
      });
      if (subcategory && subcategory.parentId !== dto.categoryId) {
        subcategoryId = null;
      }
    }

    const amount =
      dto.amount !== undefined
        ? toMoneyDecimal(dto.amount)
        : existingTransaction.amount;
    const isCreditCard = paymentMethod === PaymentMethod.CREDIT_CARD;
    const installmentsCount = isCreditCard
      ? (dto.installmentsCount ?? existingTransaction.installmentsCount ?? 1)
      : 1;
    let creditCardId: string | null = null;
    let invoiceStartMonth: number | null = null;
    let invoiceStartYear: number | null = null;

    if (isCreditCard) {
      creditCardId = dto.creditCardId ?? existingTransaction.creditCardId;
      invoiceStartMonth =
        dto.invoiceStartMonth ?? existingTransaction.invoiceStartMonth;
      invoiceStartYear =
        dto.invoiceStartYear ?? existingTransaction.invoiceStartYear;

      if (
        !creditCardId ||
        invoiceStartMonth === null ||
        invoiceStartYear === null
      ) {
        throw new BadRequestException(
          'Credit card transactions require creditCardId, invoiceStartMonth and invoiceStartYear.',
        );
      }
    }

    const shouldRebuild = shouldRebuildInstallments(existingTransaction, {
      amount,
      creditCardId,
      installmentsCount,
      invoiceStartMonth,
      invoiceStartYear,
      paymentMethod,
    });

    if (isCreditCard && shouldRebuild && creditCardId !== null) {
      await this.ensureActiveCreditCardBelongsToUser(userId, creditCardId);
    }

    const transaction = await this.prismaService.$transaction(async (tx) => {
      if (shouldRebuild) {
        const currentInstallments = await tx.installment.findMany({
          where: { transactionId: id, userId },
          select: { status: true },
        });

        if (
          currentInstallments.some(
            (installment) => installment.status !== InstallmentStatus.OPEN,
          )
        ) {
          throw new BadRequestException(
            'Transaction installments with paid or canceled status cannot be recalculated.',
          );
        }
      }

      return tx.transaction.update({
        where: {
          id,
        },
        data: {
          creditCardId,
          categoryId: effectiveCategoryId,
          ...(subcategoryId !== undefined ? { subcategoryId } : {}),
          description: dto.description,
          amount,
          transactionType,
          paymentMethod,
          purchaseDate: dto.purchaseDate,
          installmentsCount,
          invoiceStartMonth,
          invoiceStartYear,
          notes: dto.notes,
          installments: shouldRebuild
            ? isCreditCard &&
              creditCardId !== null &&
              invoiceStartMonth !== null &&
              invoiceStartYear !== null
              ? {
                  deleteMany: {},
                  create: buildInstallments({
                    userId,
                    creditCardId,
                    amount,
                    installmentsCount,
                    invoiceStartMonth,
                    invoiceStartYear,
                  }),
                }
              : {
                  deleteMany: {},
                }
            : undefined,
        },
        include: this.transactionInclude,
      });
    });

    return mapTransaction(transaction);
  }

  async remove(userId: string, id: string): Promise<TransactionResponse> {
    const transaction = await this.prismaService.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({
        where: {
          id,
          userId,
        },
        include: this.transactionInclude,
      });

      if (!existing) {
        throw new NotFoundException('Transaction not found.');
      }

      if (
        existing.installments.some(
          (installment) => installment.status === InstallmentStatus.PAID,
        )
      ) {
        throw new BadRequestException(
          'Transactions with paid installments cannot be deleted.',
        );
      }

      await tx.transaction.delete({
        where: {
          id,
        },
      });

      return existing;
    });

    return mapTransaction(transaction);
  }

  private findOwnedTransaction(
    userId: string,
    id: string,
  ): Promise<TransactionWithRelations | null> {
    return this.prismaService.transaction.findFirst({
      where: {
        id,
        userId,
      },
      include: this.transactionInclude,
    });
  }

  private async ensureCategoryMatchesTransaction(
    userId: string,
    categoryId: string,
    transactionType: TransactionType,
  ): Promise<void> {
    const category = await this.prismaService.category.findFirst({
      where: {
        id: categoryId,
        userId,
      },
    });

    if (!category) {
      throw new NotFoundException('Category not found.');
    }

    if (category.parentId !== null) {
      throw new BadRequestException(
        'Subcategories cannot be used as the main category.',
      );
    }

    if ((category.type as string) !== (transactionType as string)) {
      throw new BadRequestException(
        'Category type must match transaction type.',
      );
    }
  }

  private async ensureSubcategoryBelongsToCategory(
    userId: string,
    categoryId: string,
    subcategoryId: string,
  ): Promise<void> {
    const subcategory = await this.prismaService.category.findFirst({
      where: {
        id: subcategoryId,
        userId,
      },
    });

    if (!subcategory) {
      throw new NotFoundException('Subcategory not found.');
    }

    if (subcategory.parentId !== categoryId) {
      throw new BadRequestException(
        'Subcategory does not belong to the selected category.',
      );
    }
  }

  private async ensureActiveCreditCardBelongsToUser(
    userId: string,
    creditCardId: string,
  ): Promise<void> {
    const creditCard = await this.prismaService.creditCard.findFirst({
      where: {
        id: creditCardId,
        userId,
      },
    });

    if (!creditCard) {
      throw new NotFoundException('Credit card not found.');
    }

    if (!creditCard.isActive) {
      throw new BadRequestException(
        'Inactive credit cards cannot be used for new or recalculated transactions.',
      );
    }
  }

  private ensureCreditCardIsUsedOnlyForExpenses(
    transactionType: TransactionType,
    paymentMethod: PaymentMethod,
  ): void {
    if (
      transactionType === TransactionType.INCOME &&
      paymentMethod === PaymentMethod.CREDIT_CARD
    ) {
      throw new BadRequestException(
        'Income transactions cannot use the credit card payment method.',
      );
    }
  }
}
