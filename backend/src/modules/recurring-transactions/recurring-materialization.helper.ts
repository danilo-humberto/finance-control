import { randomUUID } from 'node:crypto';
import {
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  type CreditCard,
  type RecurringTransaction,
} from '@prisma/client';

import {
  addMonths,
  calculateInvoiceCycle,
  clampDayToMonth,
  compareMonthYear,
  getBusinessDateParts,
  type MonthYear,
} from '../../common/date/business-date.util';
import type { PrismaService } from '../../prisma/prisma.service';
import { MAX_LAZY_MATERIALIZATION_MONTHS_AHEAD } from './recurring-transactions.types';

export type MaterializationPrismaClient =
  | Prisma.TransactionClient
  | PrismaService;

export async function ensureRecurringMaterializedThrough(
  prismaService: PrismaService,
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

  const activeRecurrings = await prismaService.recurringTransaction.findMany({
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
  const existingOccurrences = await prismaService.transaction.findMany({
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

  await prismaService.$transaction(async (tx) => {
    for (const recurring of toMaterialize) {
      await materializeRecurringOccurrences(
        tx,
        recurring,
        recurring.creditCard,
        effectiveTarget,
      );
    }
  });
}

export async function materializeRecurringOccurrences(
  tx: MaterializationPrismaClient,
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
