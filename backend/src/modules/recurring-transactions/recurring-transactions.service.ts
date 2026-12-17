import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  TransactionType,
  type Category,
  type CreditCard,
  type RecurringTransaction,
  type Transaction,
} from '@prisma/client';

import {
  addMonths,
  calculateInvoiceCycle,
  clampDayToMonth,
  compareMonthYear,
  getBusinessDateParts,
  getCurrentCycleMonthYear,
  type MonthYear,
} from '../../common/date/business-date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateRecurringTransactionDto } from './dto/create-recurring-transaction.dto';
import { DeleteRecurringTransactionDto } from './dto/delete-recurring-transaction.dto';
import { QueryRecurringTransactionsDto } from './dto/query-recurring-transactions.dto';
import { UpdateRecurringTransactionDto } from './dto/update-recurring-transaction.dto';

type CategoryResponse = Omit<Category, 'userId'>;

type CreditCardResponse = Omit<CreditCard, 'limitAmount' | 'userId'> & {
  limitAmount: number;
};

type RecurringTransactionWithRelations = RecurringTransaction & {
  category: Category;
  subcategory?: Category | null;
  creditCard: CreditCard | null;
  transactions?: Transaction[];
};

export type RecurringTransactionResponse = Omit<
  RecurringTransaction,
  'amount' | 'userId'
> & {
  amount: number;
  category: CategoryResponse;
  subcategory: CategoryResponse | null;
  creditCard: CreditCardResponse | null;
};

type PrismaClientLike = Prisma.TransactionClient | PrismaService;

const DEFAULT_MATERIALIZATION_MONTHS = 12;
const MAX_LAZY_MATERIALIZATION_MONTHS_AHEAD = 60;

@Injectable()
export class RecurringTransactionsService {
  private readonly recurringInclude = {
    category: true,
    subcategory: true,
    creditCard: true,
  } satisfies Prisma.RecurringTransactionInclude;

  constructor(private readonly prismaService: PrismaService) {}

  async create(
    userId: string,
    dto: CreateRecurringTransactionDto,
  ): Promise<RecurringTransactionResponse> {
    const transactionType = dto.transactionType ?? TransactionType.EXPENSE;
    const paymentMethod = dto.paymentMethod ?? PaymentMethod.CREDIT_CARD;
    const endDate = dto.endDate ?? null;

    this.ensureCreditCardIsUsedOnlyForExpenses(transactionType, paymentMethod);
    this.ensureDateRangeIsValid(dto.startDate, endDate);
    await this.ensureCategoryMatchesTransaction(
      userId,
      dto.categoryId,
      transactionType,
    );

    if (dto.subcategoryId) {
      await this.ensureSubcategoryBelongsToCategory(
        userId,
        dto.categoryId,
        dto.subcategoryId,
      );
    }

    const amount = this.toMoneyDecimal(dto.amount);
    const isCreditCard = paymentMethod === PaymentMethod.CREDIT_CARD;
    let creditCardId: string | null = null;
    let creditCard: CreditCard | null = null;

    if (isCreditCard) {
      if (!dto.creditCardId) {
        throw new BadRequestException(
          'Credit card recurring transactions require creditCardId.',
        );
      }
      creditCard = await this.ensureActiveCreditCardBelongsToUser(
        userId,
        dto.creditCardId,
      );
      creditCardId = creditCard.id;
    }

    const recurring = await this.prismaService.$transaction(async (tx) => {
      const created = await tx.recurringTransaction.create({
        data: {
          userId,
          creditCardId,
          categoryId: dto.categoryId,
          subcategoryId: dto.subcategoryId ?? null,
          description: dto.description,
          amount,
          transactionType,
          paymentMethod,
          billingDay: dto.billingDay,
          startDate: dto.startDate,
          endDate,
          notes: dto.notes ?? null,
        },
        include: this.recurringInclude,
      });

      const firstPurchaseMonth = created.startDate.getUTCMonth() + 1;
      const firstPurchaseYear = created.startDate.getUTCFullYear();
      const firstPurchaseDate = new Date(
        Date.UTC(
          firstPurchaseYear,
          firstPurchaseMonth - 1,
          clampDayToMonth(
            created.billingDay,
            firstPurchaseMonth,
            firstPurchaseYear,
          ),
        ),
      );
      const firstCycle: MonthYear =
        isCreditCard && creditCard
          ? calculateInvoiceCycle(
              firstPurchaseDate,
              creditCard.closingDay,
              creditCard.dueDay,
            )
          : { year: firstPurchaseYear, month: firstPurchaseMonth };
      const targetEnd = addMonths(
        firstCycle,
        DEFAULT_MATERIALIZATION_MONTHS - 1,
      );

      await this.materializeOccurrences(tx, created, creditCard, targetEnd);

      return created;
    });

    return this.mapRecurringTransaction(recurring);
  }

  async findAll(
    userId: string,
    query: QueryRecurringTransactionsDto,
  ): Promise<RecurringTransactionResponse[]> {
    const resolvedIsActive =
      query.isActive === true || query.isActive === 'true'
        ? true
        : query.isActive === false || query.isActive === 'false'
          ? false
          : undefined;

    const where: Prisma.RecurringTransactionWhereInput = {
      userId,
      isActive: resolvedIsActive,
      creditCardId: query.creditCardId,
      categoryId: query.categoryId,
      subcategoryId: query.subcategoryId,
    };

    const items = await this.prismaService.recurringTransaction.findMany({
      where,
      include: this.recurringInclude,
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });

    return items.map((item) => this.mapRecurringTransaction(item));
  }

  async findOne(
    userId: string,
    id: string,
  ): Promise<RecurringTransactionResponse> {
    const recurring = await this.findOwnedRecurringTransaction(userId, id);

    if (!recurring) {
      throw new NotFoundException('Recurring transaction not found.');
    }

    return this.mapRecurringTransaction(recurring);
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateRecurringTransactionDto,
  ): Promise<RecurringTransactionResponse> {
    const existing = await this.findOwnedRecurringTransaction(userId, id);

    if (!existing) {
      throw new NotFoundException('Recurring transaction not found.');
    }

    const transactionType = dto.transactionType ?? existing.transactionType;
    const paymentMethod = dto.paymentMethod ?? existing.paymentMethod;
    const startDate = dto.startDate ?? existing.startDate;
    const endDate = dto.endDate !== undefined ? dto.endDate : existing.endDate;

    this.ensureCreditCardIsUsedOnlyForExpenses(transactionType, paymentMethod);
    this.ensureDateRangeIsValid(startDate, endDate);

    const effectiveCategoryId = dto.categoryId ?? existing.categoryId;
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
    } else if (dto.categoryId && existing.subcategoryId) {
      const subcategory = await this.prismaService.category.findFirst({
        where: { id: existing.subcategoryId, userId },
      });
      if (subcategory && subcategory.parentId !== dto.categoryId) {
        subcategoryId = null;
      }
    }

    const amount =
      dto.amount !== undefined
        ? this.toMoneyDecimal(dto.amount)
        : existing.amount;
    const isCreditCard = paymentMethod === PaymentMethod.CREDIT_CARD;
    let creditCardId: string | null = null;
    let creditCard: CreditCard | null = null;

    if (isCreditCard) {
      const resolvedCardId =
        dto.creditCardId !== undefined
          ? dto.creditCardId
          : existing.creditCardId;

      if (!resolvedCardId) {
        throw new BadRequestException(
          'Credit card recurring transactions require creditCardId.',
        );
      }

      const shouldValidateActiveCard =
        dto.creditCardId !== undefined ||
        existing.paymentMethod !== PaymentMethod.CREDIT_CARD ||
        (dto.isActive === true && !existing.isActive);

      if (shouldValidateActiveCard) {
        creditCard = await this.ensureActiveCreditCardBelongsToUser(
          userId,
          resolvedCardId,
        );
      } else {
        creditCard = await this.ensureCreditCardBelongsToUser(
          userId,
          resolvedCardId,
        );
      }

      creditCardId = creditCard.id;
    }

    const nextIsActive =
      dto.isActive !== undefined ? dto.isActive : existing.isActive;
    const nextCanceledAt =
      nextIsActive === false
        ? (existing.canceledAt ?? new Date())
        : nextIsActive === true
          ? null
          : existing.canceledAt;

    const structuralChange =
      dto.billingDay !== undefined && dto.billingDay !== existing.billingDay ||
      paymentMethod !== existing.paymentMethod ||
      creditCardId !== existing.creditCardId ||
      (dto.startDate !== undefined &&
        dto.startDate.getTime() !== existing.startDate.getTime()) ||
      (dto.endDate !== undefined &&
        (dto.endDate?.getTime() ?? null) !==
          (existing.endDate?.getTime() ?? null));

    const updated = await this.prismaService.$transaction(async (tx) => {
      const saved = await tx.recurringTransaction.update({
        where: { id },
        data: {
          creditCardId,
          categoryId: effectiveCategoryId,
          ...(subcategoryId !== undefined ? { subcategoryId } : {}),
          description: dto.description ?? existing.description,
          amount,
          transactionType,
          paymentMethod,
          billingDay: dto.billingDay ?? existing.billingDay,
          startDate,
          endDate,
          isActive: nextIsActive,
          canceledAt: nextCanceledAt,
          notes: dto.notes !== undefined ? dto.notes : existing.notes,
        },
        include: this.recurringInclude,
      });

      const referenceCard = saved.creditCard ?? existing.creditCard;
      const currentCycle = getCurrentCycleMonthYear(referenceCard);

      const relatedTransactions = await tx.transaction.findMany({
        where: {
          recurringTransactionId: id,
        },
        include: {
          installments: true,
        },
      });

      const editableFutureIds: string[] = [];
      let latestMaterializedCycle: MonthYear | null = null;

      for (const transaction of relatedTransactions) {
        const txMonth = transaction.invoiceStartMonth;
        const txYear = transaction.invoiceStartYear;

        if (!txMonth || !txYear) {
          continue;
        }

        const txCycle: MonthYear = { month: txMonth, year: txYear };
        if (
          !latestMaterializedCycle ||
          compareMonthYear(txCycle, latestMaterializedCycle) > 0
        ) {
          latestMaterializedCycle = txCycle;
        }

        const isPast = compareMonthYear(txCycle, currentCycle) < 0;
        if (isPast) {
          // Blindagem temporal: nunca alterar meses anteriores
          continue;
        }

        const allOpen = transaction.installments.every(
          (inst) => inst.status === InstallmentStatus.OPEN,
        );
        if (!allOpen) {
          continue;
        }

        editableFutureIds.push(transaction.id);
      }

      if (!saved.isActive) {
        if (editableFutureIds.length > 0) {
          await tx.transaction.deleteMany({
            where: {
              id: {
                in: editableFutureIds,
              },
            },
          });
        }
        return saved;
      }

      if (structuralChange) {
        if (editableFutureIds.length > 0) {
          await tx.transaction.deleteMany({
            where: {
              id: {
                in: editableFutureIds,
              },
            },
          });
        }

        const defaultTargetEnd = addMonths(
          currentCycle,
          DEFAULT_MATERIALIZATION_MONTHS - 1,
        );
        const targetEnd =
          latestMaterializedCycle &&
          compareMonthYear(latestMaterializedCycle, defaultTargetEnd) > 0
            ? latestMaterializedCycle
            : defaultTargetEnd;

        await this.materializeOccurrences(
          tx,
          saved,
          creditCard,
          targetEnd,
          currentCycle,
        );
      } else {
        if (editableFutureIds.length > 0) {
          const updateData: Prisma.TransactionUpdateManyMutationInput = {};

          if (dto.description !== undefined) {
            updateData.description = saved.description;
          }
          if (dto.amount !== undefined) {
            updateData.amount = saved.amount;
          }
          if (dto.notes !== undefined) {
            updateData.notes = saved.notes;
          }
          if (dto.transactionType !== undefined) {
            updateData.transactionType = saved.transactionType;
          }

          const hasCategoryUpdate =
            dto.categoryId !== undefined || subcategoryId !== undefined;

          if (Object.keys(updateData).length > 0 || hasCategoryUpdate) {
            await tx.transaction.updateMany({
              where: {
                id: {
                  in: editableFutureIds,
                },
              },
              data: {
                ...updateData,
                ...(dto.categoryId !== undefined
                  ? { categoryId: saved.categoryId }
                  : {}),
                ...(subcategoryId !== undefined
                  ? { subcategoryId: saved.subcategoryId }
                  : {}),
              },
            });
          }

          if (dto.amount !== undefined) {
            await tx.installment.updateMany({
              where: {
                transactionId: {
                  in: editableFutureIds,
                },
                status: InstallmentStatus.OPEN,
              },
              data: {
                amount: saved.amount,
              },
            });
          }
        }

        // Se foi reativada (false -> true), garante materialização da janela futura
        if (!existing.isActive && saved.isActive) {
          const targetEnd = addMonths(
            currentCycle,
            DEFAULT_MATERIALIZATION_MONTHS - 1,
          );
          await this.materializeOccurrences(
            tx,
            saved,
            creditCard,
            targetEnd,
            currentCycle,
          );
        }
      }

      return saved;
    });

    return this.mapRecurringTransaction(updated);
  }

  async remove(
    userId: string,
    id: string,
    query: DeleteRecurringTransactionDto,
  ): Promise<RecurringTransactionResponse> {
    const includeCurrentMonth =
      query.includeCurrentMonth === true ||
      query.includeCurrentMonth === 'true' ||
      query.includeCurrentMonth === '1';

    const recurring = await this.prismaService.$transaction(async (tx) => {
      const existing = await tx.recurringTransaction.findFirst({
        where: {
          id,
          userId,
        },
        include: this.recurringInclude,
      });

      if (!existing) {
        throw new NotFoundException('Recurring transaction not found.');
      }

      const currentMonthYear = getCurrentCycleMonthYear(existing.creditCard);

      const relatedTransactions = await tx.transaction.findMany({
        where: {
          recurringTransactionId: id,
        },
        include: {
          installments: true,
        },
      });

      const idsToDelete: string[] = [];

      for (const transaction of relatedTransactions) {
        const txMonth = transaction.invoiceStartMonth;
        const txYear = transaction.invoiceStartYear;

        if (!txMonth || !txYear) {
          continue;
        }

        const cmp = compareMonthYear(
          { month: txMonth, year: txYear },
          currentMonthYear,
        );

        const hasPaidInstallment = transaction.installments.some(
          (inst) => inst.status === InstallmentStatus.PAID,
        );

        if (cmp < 0) {
          // Blindagem temporal: sempre preservar meses passados
          continue;
        }

        if (cmp === 0) {
          if (includeCurrentMonth) {
            if (hasPaidInstallment) {
              throw new BadRequestException(
                'A parcela da fatura atual já foi paga e não pode ser excluída.',
              );
            }
            idsToDelete.push(transaction.id);
          }
          continue;
        }

        if (!hasPaidInstallment) {
          idsToDelete.push(transaction.id);
        }
      }

      if (idsToDelete.length > 0) {
        await tx.transaction.deleteMany({
          where: {
            id: {
              in: idsToDelete,
            },
          },
        });
      }

      await tx.transaction.updateMany({
        where: {
          recurringTransactionId: id,
        },
        data: {
          recurringTransactionId: null,
        },
      });

      await tx.recurringTransaction.delete({
        where: { id },
      });

      return existing;
    });

    return this.mapRecurringTransaction(recurring);
  }

  /**
   * Materialização sob demanda (lazy materialization):
   * garante que todas as recorrências ativas do usuário estejam materializadas
   * até o mês/ano consultado (limitado a um horizonte seguro).
   */
  async ensureMaterializedThrough(
    userId: string,
    targetYear: number,
    targetMonth: number,
  ): Promise<void> {
    const today = getBusinessDateParts();
    const maxAllowedTarget = addMonths(
      { year: today.year, month: today.month },
      MAX_LAZY_MATERIALIZATION_MONTHS_AHEAD,
    );
    const requestedTarget: MonthYear = {
      year: targetYear,
      month: targetMonth,
    };
    const effectiveTarget =
      compareMonthYear(requestedTarget, maxAllowedTarget) > 0
        ? maxAllowedTarget
        : requestedTarget;

    const activeRecurrings =
      await this.prismaService.recurringTransaction.findMany({
        where: {
          userId,
          isActive: true,
        },
        include: {
          creditCard: true,
        },
      });

    if (activeRecurrings.length === 0) {
      return;
    }

    const recurringIds = activeRecurrings.map((item) => item.id);
    const existingOccurrences = await this.prismaService.transaction.findMany({
      where: {
        recurringTransactionId: {
          in: recurringIds,
        },
      },
      select: {
        recurringTransactionId: true,
        invoiceStartYear: true,
        invoiceStartMonth: true,
      },
    });

    const latestByRecurring = new Map<string, MonthYear>();
    for (const occ of existingOccurrences) {
      if (
        !occ.recurringTransactionId ||
        !occ.invoiceStartYear ||
        !occ.invoiceStartMonth
      ) {
        continue;
      }

      const cycle: MonthYear = {
        year: occ.invoiceStartYear,
        month: occ.invoiceStartMonth,
      };
      const currentLatest = latestByRecurring.get(occ.recurringTransactionId);
      if (!currentLatest || compareMonthYear(cycle, currentLatest) > 0) {
        latestByRecurring.set(occ.recurringTransactionId, cycle);
      }
    }

    const toMaterialize = activeRecurrings.filter((recurring) => {
      const startCycle: MonthYear = {
        year: recurring.startDate.getUTCFullYear(),
        month: recurring.startDate.getUTCMonth() + 1,
      };

      if (compareMonthYear(startCycle, effectiveTarget) > 0) {
        return false;
      }

      if (recurring.endDate) {
        const endCycle: MonthYear = {
          year: recurring.endDate.getUTCFullYear(),
          month: recurring.endDate.getUTCMonth() + 1,
        };
        const latest = latestByRecurring.get(recurring.id);
        if (latest && compareMonthYear(latest, endCycle) >= 0) {
          return false;
        }
      }

      const latest = latestByRecurring.get(recurring.id);
      return !latest || compareMonthYear(latest, effectiveTarget) < 0;
    });

    if (toMaterialize.length === 0) {
      return;
    }

    await this.prismaService.$transaction(async (tx) => {
      for (const recurring of toMaterialize) {
        await this.materializeOccurrences(
          tx,
          recurring,
          recurring.creditCard,
          effectiveTarget,
        );
      }
    });
  }

  private async materializeOccurrences(
    tx: PrismaClientLike,
    recurring: RecurringTransaction,
    creditCard: CreditCard | null,
    targetEndCycle: MonthYear,
    minInvoiceCycle?: MonthYear,
  ): Promise<void> {
    const isCreditCard =
      recurring.paymentMethod === PaymentMethod.CREDIT_CARD &&
      recurring.creditCardId !== null &&
      creditCard !== null;

    const existingOccurrences = await tx.transaction.findMany({
      where: {
        recurringTransactionId: recurring.id,
      },
      select: {
        invoiceStartYear: true,
        invoiceStartMonth: true,
      },
    });

    const existingKeys = new Set<string>();
    for (const occ of existingOccurrences) {
      if (occ.invoiceStartYear !== null && occ.invoiceStartMonth !== null) {
        existingKeys.add(`${occ.invoiceStartYear}-${occ.invoiceStartMonth}`);
      }
    }

    const start = new Date(recurring.startDate);
    const startYear = start.getUTCFullYear();
    const startMonth = start.getUTCMonth() + 1;
    const endDate = recurring.endDate ? new Date(recurring.endDate) : null;

    const transactionsToCreate: Prisma.TransactionCreateManyInput[] = [];
    const installmentsToCreate: Prisma.InstallmentCreateManyInput[] = [];

    // Iteramos meses de compra suficientes para alcançar targetEndCycle (limite de segurança: 120 meses)
    for (let offset = 0; offset < 120; offset++) {
      const purchaseMonthYear = addMonths(
        { year: startYear, month: startMonth },
        offset,
      );
      const clampedDay = clampDayToMonth(
        recurring.billingDay,
        purchaseMonthYear.month,
        purchaseMonthYear.year,
      );
      const purchaseDate = new Date(
        Date.UTC(
          purchaseMonthYear.year,
          purchaseMonthYear.month - 1,
          clampedDay,
        ),
      );

      if (endDate && purchaseDate > endDate) {
        break;
      }

      const invoiceCycle =
        isCreditCard && creditCard
          ? calculateInvoiceCycle(
              purchaseDate,
              creditCard.closingDay,
              creditCard.dueDay,
            )
          : purchaseMonthYear;

      if (compareMonthYear(invoiceCycle, targetEndCycle) > 0) {
        break;
      }

      if (
        minInvoiceCycle &&
        compareMonthYear(invoiceCycle, minInvoiceCycle) < 0
      ) {
        continue;
      }

      const key = `${invoiceCycle.year}-${invoiceCycle.month}`;
      if (existingKeys.has(key)) {
        continue;
      }
      existingKeys.add(key);

      const transactionId = randomUUID();
      transactionsToCreate.push({
        id: transactionId,
        userId: recurring.userId,
        creditCardId: recurring.creditCardId,
        categoryId: recurring.categoryId,
        subcategoryId: recurring.subcategoryId ?? null,
        recurringTransactionId: recurring.id,
        description: recurring.description,
        amount: recurring.amount,
        transactionType: recurring.transactionType,
        paymentMethod: recurring.paymentMethod,
        purchaseDate,
        installmentsCount: 1,
        invoiceStartMonth: invoiceCycle.month,
        invoiceStartYear: invoiceCycle.year,
        notes: recurring.notes,
      });

      if (isCreditCard && recurring.creditCardId) {
        installmentsToCreate.push({
          transactionId,
          userId: recurring.userId,
          creditCardId: recurring.creditCardId,
          amount: recurring.amount,
          installmentNumber: 1,
          totalInstallments: 1,
          invoiceMonth: invoiceCycle.month,
          invoiceYear: invoiceCycle.year,
          status: InstallmentStatus.OPEN,
        });
      }
    }

    if (transactionsToCreate.length === 0) {
      return;
    }

    await tx.transaction.createMany({
      data: transactionsToCreate,
      skipDuplicates: true,
    });

    if (installmentsToCreate.length > 0) {
      const candidateIds = transactionsToCreate.map((item) => item.id as string);
      const persistedTransactions = await tx.transaction.findMany({
        where: {
          id: {
            in: candidateIds,
          },
        },
        select: {
          id: true,
        },
      });
      const persistedIdSet = new Set(persistedTransactions.map((t) => t.id));
      const safeInstallments = installmentsToCreate.filter((inst) =>
        persistedIdSet.has(inst.transactionId),
      );

      if (safeInstallments.length > 0) {
        await tx.installment.createMany({
          data: safeInstallments,
          skipDuplicates: true,
        });
      }
    }
  }

  private findOwnedRecurringTransaction(
    userId: string,
    id: string,
  ): Promise<RecurringTransactionWithRelations | null> {
    return this.prismaService.recurringTransaction.findFirst({
      where: {
        id,
        userId,
      },
      include: this.recurringInclude,
    });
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

  private ensureDateRangeIsValid(startDate: Date, endDate: Date | null): void {
    if (endDate && endDate < startDate) {
      throw new BadRequestException(
        'End date cannot be earlier than start date.',
      );
    }
  }

  private async ensureCategoryMatchesTransaction(
    userId: string,
    categoryId: string,
    transactionType: TransactionType,
  ): Promise<Category> {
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

    return category;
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

  private async ensureCreditCardBelongsToUser(
    userId: string,
    creditCardId: string,
  ): Promise<CreditCard> {
    const creditCard = await this.prismaService.creditCard.findFirst({
      where: {
        id: creditCardId,
        userId,
      },
    });

    if (!creditCard) {
      throw new NotFoundException('Credit card not found.');
    }

    return creditCard;
  }

  private async ensureActiveCreditCardBelongsToUser(
    userId: string,
    creditCardId: string,
  ): Promise<CreditCard> {
    const creditCard = await this.ensureCreditCardBelongsToUser(
      userId,
      creditCardId,
    );

    if (!creditCard.isActive) {
      throw new BadRequestException(
        'Inactive credit cards cannot be used for recurring transactions.',
      );
    }

    return creditCard;
  }

  private mapRecurringTransaction(
    item: RecurringTransactionWithRelations,
  ): RecurringTransactionResponse {
    return {
      id: item.id,
      creditCardId: item.creditCardId,
      categoryId: item.categoryId,
      subcategoryId: item.subcategoryId,
      description: item.description,
      amount: this.decimalToNumber(item.amount),
      transactionType: item.transactionType,
      paymentMethod: item.paymentMethod,
      billingDay: item.billingDay,
      startDate: item.startDate,
      endDate: item.endDate,
      isActive: item.isActive,
      canceledAt: item.canceledAt,
      notes: item.notes,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      category: this.mapCategory(item.category),
      subcategory: item.subcategory ? this.mapCategory(item.subcategory) : null,
      creditCard: this.mapCreditCard(item.creditCard),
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

  private mapCreditCard(creditCard: CreditCard | null): CreditCardResponse | null {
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

  private toMoneyDecimal(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value).toDecimalPlaces(
      2,
      Prisma.Decimal.ROUND_HALF_UP,
    );
  }

  private decimalToNumber(value: Prisma.Decimal): number {
    return value.toNumber();
  }
}
