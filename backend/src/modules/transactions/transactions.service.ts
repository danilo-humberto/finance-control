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
  type Category,
  type CreditCard,
  type Installment,
  type Transaction,
} from '@prisma/client';

import { getBusinessDateParts } from '../../common/date/business-date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { RecurringTransactionsService } from '../recurring-transactions/recurring-transactions.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { QueryMonthlyExpensesByCategoryDto } from './dto/query-monthly-expenses-by-category.dto';
import { QueryTransactionsDto } from './dto/query-transactions.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

type CategoryResponse = Omit<Category, 'userId'>;

type CreditCardResponse = Omit<CreditCard, 'limitAmount' | 'userId'> & {
  limitAmount: number;
};

type InstallmentResponse = Omit<Installment, 'amount' | 'userId'> & {
  amount: number;
};

type TransactionWithRelations = Transaction & {
  category: Category;
  subcategory: Category | null;
  creditCard: CreditCard | null;
  installments: Installment[];
};

export type TransactionResponse = Omit<Transaction, 'amount' | 'userId'> & {
  amount: number;
  category: CategoryResponse;
  subcategory: CategoryResponse | null;
  creditCard: CreditCardResponse | null;
  installments: InstallmentResponse[];
};

export type PaginatedTransactionsResponse = {
  items: TransactionResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

export type MonthlySubcategoryExpenseResponse = {
  id: string | null;
  name: string;
  color: string | null;
  icon: string | null;
  amount: number;
  percentageOfCategory: number;
  percentageOfMonth: number;
  categoryId: string;
  categoryName: string;
};

export type MonthlyCategoryExpenseResponse = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  amount: number;
  percentage: number;
  subcategories: MonthlySubcategoryExpenseResponse[];
};

export type MonthlyExpensesByCategoryResponse = {
  month: number;
  year: number;
  total: number;
  categories: MonthlyCategoryExpenseResponse[];
};

type CategorySummaryPick = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
};

type SubcategoryGroupAccumulator = {
  id: string | null;
  name: string;
  color: string | null;
  icon: string | null;
  amount: Prisma.Decimal;
};

type CategoryGroupAccumulator = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  amount: Prisma.Decimal;
  subcategories: Map<string, SubcategoryGroupAccumulator>;
};

const NO_SUBCATEGORY_KEY = '__none__';
const NO_SUBCATEGORY_LABEL = 'Sem subcategoria';

@Injectable()
export class TransactionsService {
  private readonly transactionInclude = {
    category: true,
    subcategory: true,
    creditCard: true,
    installments: {
      orderBy: {
        installmentNumber: 'asc',
      },
    },
  } satisfies Prisma.TransactionInclude;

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

    const amount = this.toMoneyDecimal(dto.amount);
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
                create: this.buildInstallments({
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

    return this.mapTransaction(transaction);
  }

  async findAll(
    userId: string,
    query: QueryTransactionsDto,
  ): Promise<PaginatedTransactionsResponse> {
    if (query.endDate) {
      await this.recurringTransactionsService?.ensureMaterializedThrough(
        userId,
        query.endDate.getUTCFullYear(),
        query.endDate.getUTCMonth() + 1,
      );
    } else {
      const today = getBusinessDateParts();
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

    if (query.startDate || query.endDate) {
      where.purchaseDate = {
        gte: query.startDate,
        lte: query.endDate,
      };
    }

    const [total, transactions] = await Promise.all([
      this.prismaService.transaction.count({
        where: {
          ...where,
        },
      }),
      this.prismaService.transaction.findMany({
        where: {
          ...where,
        },
        include: this.transactionInclude,
        orderBy: [{ purchaseDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
    ]);

    return {
      items: transactions.map((transaction) => this.mapTransaction(transaction)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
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

    const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const startOfNextMonth = new Date(Date.UTC(year, month, 1));

    const [nonCardExpenses, cardInstallments] = await Promise.all([
      this.prismaService.transaction.findMany({
        where: {
          userId,
          transactionType: TransactionType.EXPENSE,
          paymentMethod: {
            not: PaymentMethod.CREDIT_CARD,
          },
          purchaseDate: {
            gte: startOfMonth,
            lt: startOfNextMonth,
          },
        },
        select: {
          amount: true,
          category: {
            select: {
              id: true,
              name: true,
              color: true,
              icon: true,
            },
          },
          subcategory: {
            select: {
              id: true,
              name: true,
              color: true,
              icon: true,
            },
          },
        },
      }),
      this.prismaService.installment.findMany({
        where: {
          userId,
          invoiceMonth: month,
          invoiceYear: year,
          status: {
            not: InstallmentStatus.CANCELED,
          },
          transaction: {
            userId,
            transactionType: TransactionType.EXPENSE,
            paymentMethod: PaymentMethod.CREDIT_CARD,
          },
        },
        select: {
          amount: true,
          transaction: {
            select: {
              category: {
                select: {
                  id: true,
                  name: true,
                  color: true,
                  icon: true,
                },
              },
              subcategory: {
                select: {
                  id: true,
                  name: true,
                  color: true,
                  icon: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const categoryGroups = new Map<string, CategoryGroupAccumulator>();
    let totalDecimal = new Prisma.Decimal(0);

    const accumulateExpense = (
      amount: Prisma.Decimal,
      category: CategorySummaryPick,
      subcategory: CategorySummaryPick | null,
    ) => {
      if (amount.lte(0)) {
        return;
      }

      totalDecimal = totalDecimal.plus(amount);

      let categoryGroup = categoryGroups.get(category.id);
      if (!categoryGroup) {
        categoryGroup = {
          id: category.id,
          name: category.name,
          color: category.color,
          icon: category.icon,
          amount: new Prisma.Decimal(0),
          subcategories: new Map<string, SubcategoryGroupAccumulator>(),
        };
        categoryGroups.set(category.id, categoryGroup);
      }

      categoryGroup.amount = categoryGroup.amount.plus(amount);

      const subcategoryKey = subcategory?.id ?? NO_SUBCATEGORY_KEY;
      let subcategoryGroup = categoryGroup.subcategories.get(subcategoryKey);

      if (!subcategoryGroup) {
        subcategoryGroup = {
          id: subcategory?.id ?? null,
          name: subcategory?.name ?? NO_SUBCATEGORY_LABEL,
          color: subcategory?.color ?? null,
          icon: subcategory?.icon ?? null,
          amount: new Prisma.Decimal(0),
        };
        categoryGroup.subcategories.set(subcategoryKey, subcategoryGroup);
      }

      subcategoryGroup.amount = subcategoryGroup.amount.plus(amount);
    };

    for (const expense of nonCardExpenses) {
      accumulateExpense(expense.amount, expense.category, expense.subcategory);
    }

    for (const installment of cardInstallments) {
      accumulateExpense(
        installment.amount,
        installment.transaction.category,
        installment.transaction.subcategory,
      );
    }

    const categories: MonthlyCategoryExpenseResponse[] = Array.from(
      categoryGroups.values(),
    )
      .sort((left, right) => {
        const diff = right.amount.comparedTo(left.amount);
        return diff !== 0 ? diff : left.name.localeCompare(right.name, 'pt-BR');
      })
      .map((categoryGroup) => {
        const subcategories: MonthlySubcategoryExpenseResponse[] = Array.from(
          categoryGroup.subcategories.values(),
        )
          .sort((left, right) => {
            const diff = right.amount.comparedTo(left.amount);
            if (diff !== 0) {
              return diff;
            }
            if (left.id === null && right.id !== null) {
              return 1;
            }
            if (left.id !== null && right.id === null) {
              return -1;
            }
            return left.name.localeCompare(right.name, 'pt-BR');
          })
          .map((subcategoryGroup) => ({
            id: subcategoryGroup.id,
            name: subcategoryGroup.name,
            color: subcategoryGroup.color,
            icon: subcategoryGroup.icon,
            amount: this.decimalToRoundedNumber(subcategoryGroup.amount),
            percentageOfCategory: this.calculatePercentage(
              subcategoryGroup.amount,
              categoryGroup.amount,
            ),
            percentageOfMonth: this.calculatePercentage(
              subcategoryGroup.amount,
              totalDecimal,
            ),
            categoryId: categoryGroup.id,
            categoryName: categoryGroup.name,
          }));

        return {
          id: categoryGroup.id,
          name: categoryGroup.name,
          color: categoryGroup.color,
          icon: categoryGroup.icon,
          amount: this.decimalToRoundedNumber(categoryGroup.amount),
          percentage: this.calculatePercentage(
            categoryGroup.amount,
            totalDecimal,
          ),
          subcategories,
        };
      });

    return {
      month,
      year,
      total: this.decimalToRoundedNumber(totalDecimal),
      categories,
    };
  }

  async findOne(userId: string, id: string): Promise<TransactionResponse> {
    const transaction = await this.findOwnedTransaction(userId, id);

    if (!transaction) {
      throw new NotFoundException('Transaction not found.');
    }

    return this.mapTransaction(transaction);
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
        ? this.toMoneyDecimal(dto.amount)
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

    const shouldRebuildInstallments = this.shouldRebuildInstallments(
      existingTransaction,
      {
        amount,
        creditCardId,
        installmentsCount,
        invoiceStartMonth,
        invoiceStartYear,
        paymentMethod,
      },
    );

    if (isCreditCard && shouldRebuildInstallments && creditCardId !== null) {
      await this.ensureActiveCreditCardBelongsToUser(userId, creditCardId);
    }

    const transaction = await this.prismaService.$transaction(async (tx) => {
      if (shouldRebuildInstallments) {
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
          installments: shouldRebuildInstallments
            ? isCreditCard &&
              creditCardId !== null &&
              invoiceStartMonth !== null &&
              invoiceStartYear !== null
              ? {
                  deleteMany: {},
                  create: this.buildInstallments({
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

    return this.mapTransaction(transaction);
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

    return this.mapTransaction(transaction);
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

  private async ensureTransactionBelongsToUser(
    userId: string,
    id: string,
  ): Promise<void> {
    const transaction = await this.prismaService.transaction.findFirst({
      where: {
        id,
        userId,
      },
      select: {
        id: true,
      },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found.');
    }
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

  private shouldRebuildInstallments(
    transaction: TransactionWithRelations,
    params: {
      amount: Prisma.Decimal;
      creditCardId: string | null;
      installmentsCount: number;
      invoiceStartMonth: number | null;
      invoiceStartYear: number | null;
      paymentMethod: PaymentMethod;
    },
  ): boolean {
    return (
      transaction.paymentMethod !== params.paymentMethod ||
      !transaction.amount.equals(params.amount) ||
      transaction.creditCardId !== params.creditCardId ||
      transaction.installmentsCount !== params.installmentsCount ||
      transaction.invoiceStartMonth !== params.invoiceStartMonth ||
      transaction.invoiceStartYear !== params.invoiceStartYear
    );
  }

  private buildInstallments(params: {
    userId: string;
    creditCardId: string;
    amount: Prisma.Decimal;
    installmentsCount: number;
    invoiceStartMonth: number;
    invoiceStartYear: number;
  }): Prisma.InstallmentCreateWithoutTransactionInput[] {
    const totalCents = params.amount.mul(100).toNumber();
    const baseCents = Math.trunc(totalCents / params.installmentsCount);
    const remainingCents = totalCents - baseCents * params.installmentsCount;

    return Array.from({ length: params.installmentsCount }, (_, index) => {
      const installmentCents =
        index === params.installmentsCount - 1
          ? baseCents + remainingCents
          : baseCents;
      const invoiceDate = this.calculateInvoiceDate(
        params.invoiceStartMonth,
        params.invoiceStartYear,
        index,
      );

      return {
        user: {
          connect: {
            id: params.userId,
          },
        },
        creditCard: {
          connect: {
            id: params.creditCardId,
          },
        },
        amount: new Prisma.Decimal(installmentCents).div(100),
        installmentNumber: index + 1,
        totalInstallments: params.installmentsCount,
        invoiceMonth: invoiceDate.month,
        invoiceYear: invoiceDate.year,
        status: InstallmentStatus.OPEN,
      };
    });
  }

  private calculateInvoiceDate(
    startMonth: number,
    startYear: number,
    installmentIndex: number,
  ): { month: number; year: number } {
    const zeroBasedMonth = startMonth - 1 + installmentIndex;

    return {
      month: (zeroBasedMonth % 12) + 1,
      year: startYear + Math.floor(zeroBasedMonth / 12),
    };
  }

  private toMoneyDecimal(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value).toDecimalPlaces(
      2,
      Prisma.Decimal.ROUND_HALF_UP,
    );
  }

  private mapTransaction(
    transaction: TransactionWithRelations,
  ): TransactionResponse {
    return {
      id: transaction.id,
      creditCardId: transaction.creditCardId,
      categoryId: transaction.categoryId,
      subcategoryId: transaction.subcategoryId,
      recurringTransactionId: transaction.recurringTransactionId,
      description: transaction.description,
      amount: this.decimalToNumber(transaction.amount),
      transactionType: transaction.transactionType,
      paymentMethod: transaction.paymentMethod,
      purchaseDate: transaction.purchaseDate,
      installmentsCount: transaction.installmentsCount,
      invoiceStartMonth: transaction.invoiceStartMonth,
      invoiceStartYear: transaction.invoiceStartYear,
      notes: transaction.notes,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
      category: this.mapCategory(transaction.category),
      subcategory: transaction.subcategory
        ? this.mapCategory(transaction.subcategory)
        : null,
      creditCard: this.mapCreditCard(transaction.creditCard),
      installments: transaction.installments.map((installment) =>
        this.mapInstallment(installment),
      ),
    };
  }

  private mapCategory(category: Category): CategoryResponse {
    return {
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      type: category.type,
      parentId: category.parentId,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }

  private mapCreditCard(
    creditCard: CreditCard | null,
  ): CreditCardResponse | null {
    if (!creditCard) {
      return null;
    }

    return {
      id: creditCard.id,
      name: creditCard.name,
      lastFourDigits: creditCard.lastFourDigits,
      limitAmount: this.decimalToNumber(creditCard.limitAmount),
      closingDay: creditCard.closingDay,
      dueDay: creditCard.dueDay,
      color: creditCard.color,
      isActive: creditCard.isActive,
      createdAt: creditCard.createdAt,
      updatedAt: creditCard.updatedAt,
    };
  }

  private mapInstallment(installment: Installment): InstallmentResponse {
    return {
      id: installment.id,
      transactionId: installment.transactionId,
      creditCardId: installment.creditCardId,
      amount: this.decimalToNumber(installment.amount),
      installmentNumber: installment.installmentNumber,
      totalInstallments: installment.totalInstallments,
      invoiceMonth: installment.invoiceMonth,
      invoiceYear: installment.invoiceYear,
      status: installment.status,
      createdAt: installment.createdAt,
      updatedAt: installment.updatedAt,
    };
  }

  private decimalToNumber(value: Prisma.Decimal): number {
    return value.toNumber();
  }

  private decimalToRoundedNumber(value: Prisma.Decimal): number {
    return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
  }

  private calculatePercentage(
    part: Prisma.Decimal,
    whole: Prisma.Decimal,
  ): number {
    if (whole.lte(0)) {
      return 0;
    }

    return part
      .div(whole)
      .mul(100)
      .toDecimalPlaces(1, Prisma.Decimal.ROUND_HALF_UP)
      .toNumber();
  }
}
