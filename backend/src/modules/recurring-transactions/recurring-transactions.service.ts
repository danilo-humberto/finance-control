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
} from '@prisma/client';

import {
  addMonths,
  calculateInvoiceCycle,
  clampDayToMonth,
  compareMonthYear,
  getCurrentCycleMonthYear,
  type MonthYear,
} from '../../common/date/business-date.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateRecurringTransactionDto } from './dto/create-recurring-transaction.dto';
import { DeleteRecurringTransactionDto } from './dto/delete-recurring-transaction.dto';
import { QueryRecurringTransactionsDto } from './dto/query-recurring-transactions.dto';
import { UpdateRecurringTransactionDto } from './dto/update-recurring-transaction.dto';
import {
  ensureRecurringMaterializedThrough,
  materializeRecurringOccurrences,
} from './recurring-materialization.helper';
import {
  mapRecurringTransaction,
  toMoneyDecimal,
} from './recurring-transactions.mapper';
import {
  DEFAULT_MATERIALIZATION_MONTHS,
  RECURRING_TRANSACTION_INCLUDE,
  type RecurringTransactionResponse,
  type RecurringTransactionWithRelations,
} from './recurring-transactions.types';

export type { RecurringTransactionResponse } from './recurring-transactions.types';

@Injectable()
export class RecurringTransactionsService {
  private readonly recurringInclude = RECURRING_TRANSACTION_INCLUDE;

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

    const amount = toMoneyDecimal(dto.amount);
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

      await materializeRecurringOccurrences(tx, created, creditCard, targetEnd);

      return created;
    });

    return mapRecurringTransaction(recurring);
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

    return items.map((item) => mapRecurringTransaction(item));
  }

  async findOne(
    userId: string,
    id: string,
  ): Promise<RecurringTransactionResponse> {
    const recurring = await this.findOwnedRecurringTransaction(userId, id);

    if (!recurring) {
      throw new NotFoundException('Recurring transaction not found.');
    }

    return mapRecurringTransaction(recurring);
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
        ? toMoneyDecimal(dto.amount)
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

        await materializeRecurringOccurrences(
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
          await materializeRecurringOccurrences(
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

    return mapRecurringTransaction(updated);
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

    return mapRecurringTransaction(recurring);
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
    await ensureRecurringMaterializedThrough(
      this.prismaService,
      userId,
      targetYear,
      targetMonth,
    );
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
}
