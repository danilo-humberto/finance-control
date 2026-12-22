import { Injectable, Optional } from '@nestjs/common';
import {
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  TransactionType,
} from '@prisma/client';

import {
  addMonths,
  clampDayToMonth,
  getBusinessDateParts,
  getCurrentCycleMonthYear,
} from '../../common/date/business-date.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreditCardsService,
  type CreditCardResponse,
} from '../credit-cards/credit-cards.service';
import { RecurringTransactionsService } from '../recurring-transactions/recurring-transactions.service';
import {
  TransactionsService,
  type MonthlyExpensesByCategoryResponse,
  type TransactionResponse,
} from '../transactions/transactions.service';
import { QueryCommitmentForecastDto } from './dto/query-commitment-forecast.dto';
import { QueryDashboardSummaryDto } from './dto/query-dashboard-summary.dto';

export type CommitmentForecastMonthItem = {
  month: number;
  year: number;
  installmentsAmount: number;
  installmentsCount: number;
  recurringAmount: number;
  recurringCount: number;
  totalAmount: number;
};

export type DashboardCommitmentForecastResponse = {
  startMonth: number;
  startYear: number;
  monthsCount: number;
  creditCardId: string | null;
  totalCommitted: number;
  totalInstallments: number;
  totalRecurring: number;
  averageMonthly: number;
  peakMonth: {
    month: number;
    year: number;
    totalAmount: number;
  } | null;
  months: CommitmentForecastMonthItem[];
};

export type DashboardInvoiceSummary = {
  id: string;
  creditCardId: string;
  cardName: string;
  cardColor: string | null;
  status: InstallmentStatus;
  total: number;
  openAmount: number;
  paidAmount: number;
  limit: number;
  usedLimit: number;
  availableLimit: number;
  usedPercentage: number;
  dueDate: string;
  closingDate: string;
  month: number;
  year: number;
};

export type DashboardNextInvoiceSummary = {
  creditCardId: string;
  cardName: string;
  cardColor: string | null;
  openAmount: number;
  dueDate: string;
  month: number;
  year: number;
};

export type DashboardSummaryResponse = {
  month: number;
  year: number;
  kpis: {
    openInvoicesTotal: number;
    committedLimitTotal: number;
    totalCreditLimit: number;
    committedLimitPercentage: number;
    monthlyExpenses: number;
    previousMonthExpenses: number;
    monthlyExpensesChangePercent: number | null;
    monthlyIncome: number;
    monthlyBalance: number;
    nextInvoice: DashboardNextInvoiceSummary | null;
  };
  currentInvoices: DashboardInvoiceSummary[];
  expensesByCategory: MonthlyExpensesByCategoryResponse;
  recentTransactions: TransactionResponse[];
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly creditCardsService: CreditCardsService,
    private readonly transactionsService: TransactionsService,
    @Optional()
    private readonly recurringTransactionsService?: RecurringTransactionsService,
  ) {}

  async getSummary(
    userId: string,
    query: QueryDashboardSummaryDto,
  ): Promise<DashboardSummaryResponse> {
    const today = getBusinessDateParts();
    const hasExplicitPeriod =
      query.month !== undefined || query.year !== undefined;
    const month = query.month ?? today.month;
    const year = query.year ?? today.year;

    const previousPeriod = addMonths({ month, year }, -1);
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
    const startOfNextMonth = new Date(Date.UTC(year, month, 1));
    const startOfPrevMonth = new Date(
      Date.UTC(previousPeriod.year, previousPeriod.month - 1, 1),
    );

    const allCards = await this.creditCardsService.findAll(userId);
    const activeCards = allCards.filter((card) => card.isActive);

    const cardPeriods = activeCards.map((card) => {
      const targetCycle = hasExplicitPeriod
        ? { month, year }
        : getCurrentCycleMonthYear(card);
      return {
        card,
        month: targetCycle.month,
        year: targetCycle.year,
      };
    });

    let maxMaterializeYear = year;
    let maxMaterializeMonth = month;
    for (const item of cardPeriods) {
      if (
        item.year > maxMaterializeYear ||
        (item.year === maxMaterializeYear && item.month > maxMaterializeMonth)
      ) {
        maxMaterializeYear = item.year;
        maxMaterializeMonth = item.month;
      }
    }

    await this.recurringTransactionsService?.ensureMaterializedThrough(
      userId,
      maxMaterializeYear,
      maxMaterializeMonth,
    );

    const uniquePeriods = Array.from(
      new Map(
        cardPeriods.map((item) => [
          `${item.year}-${item.month}`,
          { invoiceYear: item.year, invoiceMonth: item.month },
        ]),
      ).values(),
    );

    const activeCardIds = activeCards.map((card) => card.id);

    const [
      expensesByCategory,
      recentTransactionsResult,
      monthlyIncomeAggregate,
      prevNonCardExpenseAggregate,
      prevCardExpenseAggregate,
      invoiceInstallmentsGrouped,
    ] = await Promise.all([
      this.transactionsService.getMonthlyExpensesByCategory(userId, {
        month,
        year,
      }),
      this.transactionsService.findAll(userId, {
        page: 1,
        limit: 5,
        includeFuture: false,
      }),
      this.prismaService.transaction.aggregate({
        where: {
          userId,
          transactionType: TransactionType.INCOME,
          purchaseDate: {
            gte: startOfMonth,
            lt: startOfNextMonth,
          },
        },
        _sum: {
          amount: true,
        },
      }),
      this.prismaService.transaction.aggregate({
        where: {
          userId,
          transactionType: TransactionType.EXPENSE,
          paymentMethod: {
            not: PaymentMethod.CREDIT_CARD,
          },
          purchaseDate: {
            gte: startOfPrevMonth,
            lt: startOfMonth,
          },
        },
        _sum: {
          amount: true,
        },
      }),
      this.prismaService.installment.aggregate({
        where: {
          userId,
          invoiceMonth: previousPeriod.month,
          invoiceYear: previousPeriod.year,
          status: {
            not: InstallmentStatus.CANCELED,
          },
          transaction: {
            userId,
            transactionType: TransactionType.EXPENSE,
            paymentMethod: PaymentMethod.CREDIT_CARD,
          },
        },
        _sum: {
          amount: true,
        },
      }),
      activeCardIds.length > 0 && uniquePeriods.length > 0
        ? this.prismaService.installment.groupBy({
            by: ['creditCardId', 'invoiceYear', 'invoiceMonth', 'status'],
            where: {
              userId,
              creditCardId: {
                in: activeCardIds,
              },
              status: {
                not: InstallmentStatus.CANCELED,
              },
              OR: uniquePeriods,
            },
            _sum: {
              amount: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const invoiceTotalsMap = new Map<
      string,
      { open: Prisma.Decimal; paid: Prisma.Decimal }
    >();

    for (const row of invoiceInstallmentsGrouped) {
      if (!row.creditCardId) {
        continue;
      }

      const key = `${row.creditCardId}:${row.invoiceYear}-${row.invoiceMonth}`;
      const entry = invoiceTotalsMap.get(key) ?? {
        open: new Prisma.Decimal(0),
        paid: new Prisma.Decimal(0),
      };
      const amount = row._sum.amount ?? new Prisma.Decimal(0);

      if (row.status === InstallmentStatus.OPEN) {
        entry.open = entry.open.plus(amount);
      } else if (row.status === InstallmentStatus.PAID) {
        entry.paid = entry.paid.plus(amount);
      }

      invoiceTotalsMap.set(key, entry);
    }

    const currentInvoices: DashboardInvoiceSummary[] = cardPeriods.map(
      ({ card, month: invoiceMonth, year: invoiceYear }) => {
        const key = `${card.id}:${invoiceYear}-${invoiceMonth}`;
        const totals = invoiceTotalsMap.get(key) ?? {
          open: new Prisma.Decimal(0),
          paid: new Prisma.Decimal(0),
        };
        const openAmount = this.roundMoney(totals.open);
        const paidAmount = this.roundMoney(totals.paid);
        const total = this.roundMoney(totals.open.plus(totals.paid));
        const status =
          openAmount > 0
            ? InstallmentStatus.OPEN
            : paidAmount > 0
              ? InstallmentStatus.PAID
              : InstallmentStatus.OPEN;

        const usedPercentage =
          card.limitAmount > 0
            ? Math.round((card.usedLimit / card.limitAmount) * 100)
            : 0;

        return {
          id: `${card.id}-${invoiceMonth}-${invoiceYear}`,
          creditCardId: card.id,
          cardName: card.name,
          cardColor: card.color,
          status,
          total,
          openAmount,
          paidAmount,
          limit: card.limitAmount,
          usedLimit: card.usedLimit,
          availableLimit: card.availableLimit,
          usedPercentage,
          dueDate: this.formatDueDateIso(card.dueDay, invoiceMonth, invoiceYear),
          closingDate: this.formatClosingDateIso(
            card,
            invoiceMonth,
            invoiceYear,
          ),
          month: invoiceMonth,
          year: invoiceYear,
        };
      },
    );

    const openInvoicesTotalDecimal = currentInvoices.reduce(
      (sum, invoice) => sum.plus(invoice.openAmount),
      new Prisma.Decimal(0),
    );
    const committedLimitTotalDecimal = activeCards.reduce(
      (sum, card) => sum.plus(card.usedLimit),
      new Prisma.Decimal(0),
    );
    const totalCreditLimitDecimal = activeCards.reduce(
      (sum, card) => sum.plus(card.limitAmount),
      new Prisma.Decimal(0),
    );

    const committedLimitPercentage = totalCreditLimitDecimal.gt(0)
      ? Math.round(
          committedLimitTotalDecimal
            .div(totalCreditLimitDecimal)
            .mul(100)
            .toNumber(),
        )
      : 0;

    const monthlyExpensesDecimal = new Prisma.Decimal(expensesByCategory.total);
    const previousMonthExpensesDecimal = (
      prevNonCardExpenseAggregate._sum.amount ?? new Prisma.Decimal(0)
    ).plus(prevCardExpenseAggregate._sum.amount ?? new Prisma.Decimal(0));

    const monthlyExpensesChangePercent = previousMonthExpensesDecimal.gt(0)
      ? monthlyExpensesDecimal
          .minus(previousMonthExpensesDecimal)
          .div(previousMonthExpensesDecimal)
          .mul(100)
          .toDecimalPlaces(1, Prisma.Decimal.ROUND_HALF_UP)
          .toNumber()
      : null;

    const monthlyIncomeDecimal =
      monthlyIncomeAggregate._sum.amount ?? new Prisma.Decimal(0);
    const monthlyBalanceDecimal = monthlyIncomeDecimal.minus(
      monthlyExpensesDecimal,
    );

    const nextOpenInvoice =
      currentInvoices
        .filter((invoice) => invoice.openAmount > 0)
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate))[0] ??
      null;

    return {
      month,
      year,
      kpis: {
        openInvoicesTotal: this.roundMoney(openInvoicesTotalDecimal),
        committedLimitTotal: this.roundMoney(committedLimitTotalDecimal),
        totalCreditLimit: this.roundMoney(totalCreditLimitDecimal),
        committedLimitPercentage,
        monthlyExpenses: this.roundMoney(monthlyExpensesDecimal),
        previousMonthExpenses: this.roundMoney(previousMonthExpensesDecimal),
        monthlyExpensesChangePercent,
        monthlyIncome: this.roundMoney(monthlyIncomeDecimal),
        monthlyBalance: this.roundMoney(monthlyBalanceDecimal),
        nextInvoice: nextOpenInvoice
          ? {
              creditCardId: nextOpenInvoice.creditCardId,
              cardName: nextOpenInvoice.cardName,
              cardColor: nextOpenInvoice.cardColor,
              openAmount: nextOpenInvoice.openAmount,
              dueDate: nextOpenInvoice.dueDate,
              month: nextOpenInvoice.month,
              year: nextOpenInvoice.year,
            }
          : null,
      },
      currentInvoices,
      expensesByCategory,
      recentTransactions: recentTransactionsResult.items,
    };
  }

  async getCommitmentForecast(
    userId: string,
    query: QueryCommitmentForecastDto,
  ): Promise<DashboardCommitmentForecastResponse> {
    const today = getBusinessDateParts();
    const startMonth = query.month ?? today.month;
    const startYear = query.year ?? today.year;
    const monthsCount = query.months ?? 6;
    const creditCardId = query.creditCardId ?? null;

    const periods = Array.from({ length: monthsCount }, (_, index) =>
      addMonths({ month: startMonth, year: startYear }, index),
    );
    const lastPeriod = periods[periods.length - 1];
    const nextAfterLastPeriod = addMonths(lastPeriod, 1);

    await this.recurringTransactionsService?.ensureMaterializedThrough(
      userId,
      lastPeriod.year,
      lastPeriod.month,
    );

    const periodFilters = periods.map((period) => ({
      invoiceYear: period.year,
      invoiceMonth: period.month,
    }));

    const startDate = new Date(Date.UTC(startYear, startMonth - 1, 1));
    const endDateExclusive = new Date(
      Date.UTC(nextAfterLastPeriod.year, nextAfterLastPeriod.month - 1, 1),
    );

    const cardFilter = creditCardId ? { creditCardId } : {};

    const [
      nonRecurringInstallmentsGrouped,
      recurringInstallmentsGrouped,
      nonCardRecurringTransactions,
    ] = await Promise.all([
      this.prismaService.installment.groupBy({
        by: ['invoiceYear', 'invoiceMonth'],
        where: {
          userId,
          ...cardFilter,
          status: {
            not: InstallmentStatus.CANCELED,
          },
          OR: periodFilters,
          transaction: {
            userId,
            transactionType: TransactionType.EXPENSE,
            paymentMethod: PaymentMethod.CREDIT_CARD,
            recurringTransactionId: null,
          },
        },
        _sum: {
          amount: true,
        },
        _count: {
          _all: true,
        },
      }),
      this.prismaService.installment.groupBy({
        by: ['invoiceYear', 'invoiceMonth'],
        where: {
          userId,
          ...cardFilter,
          status: {
            not: InstallmentStatus.CANCELED,
          },
          OR: periodFilters,
          transaction: {
            userId,
            transactionType: TransactionType.EXPENSE,
            paymentMethod: PaymentMethod.CREDIT_CARD,
            recurringTransactionId: {
              not: null,
            },
          },
        },
        _sum: {
          amount: true,
        },
        _count: {
          _all: true,
        },
      }),
      creditCardId
        ? Promise.resolve([])
        : this.prismaService.transaction.findMany({
            where: {
              userId,
              transactionType: TransactionType.EXPENSE,
              paymentMethod: {
                not: PaymentMethod.CREDIT_CARD,
              },
              recurringTransactionId: {
                not: null,
              },
              purchaseDate: {
                gte: startDate,
                lt: endDateExclusive,
              },
            },
            select: {
              amount: true,
              purchaseDate: true,
            },
          }),
    ]);

    const bucketByPeriod = new Map<
      string,
      {
        installmentsAmount: Prisma.Decimal;
        installmentsCount: number;
        recurringAmount: Prisma.Decimal;
        recurringCount: number;
      }
    >();

    for (const period of periods) {
      bucketByPeriod.set(`${period.year}-${period.month}`, {
        installmentsAmount: new Prisma.Decimal(0),
        installmentsCount: 0,
        recurringAmount: new Prisma.Decimal(0),
        recurringCount: 0,
      });
    }

    for (const row of nonRecurringInstallmentsGrouped) {
      const bucket = bucketByPeriod.get(
        `${row.invoiceYear}-${row.invoiceMonth}`,
      );
      if (!bucket) {
        continue;
      }
      bucket.installmentsAmount = bucket.installmentsAmount.plus(
        row._sum.amount ?? new Prisma.Decimal(0),
      );
      bucket.installmentsCount += row._count._all;
    }

    for (const row of recurringInstallmentsGrouped) {
      const bucket = bucketByPeriod.get(
        `${row.invoiceYear}-${row.invoiceMonth}`,
      );
      if (!bucket) {
        continue;
      }
      bucket.recurringAmount = bucket.recurringAmount.plus(
        row._sum.amount ?? new Prisma.Decimal(0),
      );
      bucket.recurringCount += row._count._all;
    }

    for (const transaction of nonCardRecurringTransactions) {
      const txYear = transaction.purchaseDate.getUTCFullYear();
      const txMonth = transaction.purchaseDate.getUTCMonth() + 1;
      const bucket = bucketByPeriod.get(`${txYear}-${txMonth}`);
      if (!bucket) {
        continue;
      }
      bucket.recurringAmount = bucket.recurringAmount.plus(transaction.amount);
      bucket.recurringCount += 1;
    }

    let totalInstallmentsDecimal = new Prisma.Decimal(0);
    let totalRecurringDecimal = new Prisma.Decimal(0);

    const months: CommitmentForecastMonthItem[] = periods.map((period) => {
      const bucket = bucketByPeriod.get(`${period.year}-${period.month}`)!;
      const totalDecimal = bucket.installmentsAmount.plus(
        bucket.recurringAmount,
      );

      totalInstallmentsDecimal = totalInstallmentsDecimal.plus(
        bucket.installmentsAmount,
      );
      totalRecurringDecimal = totalRecurringDecimal.plus(
        bucket.recurringAmount,
      );

      return {
        month: period.month,
        year: period.year,
        installmentsAmount: this.roundMoney(bucket.installmentsAmount),
        installmentsCount: bucket.installmentsCount,
        recurringAmount: this.roundMoney(bucket.recurringAmount),
        recurringCount: bucket.recurringCount,
        totalAmount: this.roundMoney(totalDecimal),
      };
    });

    const totalCommittedDecimal = totalInstallmentsDecimal.plus(
      totalRecurringDecimal,
    );
    const averageMonthlyDecimal =
      monthsCount > 0
        ? totalCommittedDecimal.div(monthsCount)
        : new Prisma.Decimal(0);

    const peakMonthCandidate = months.reduce<CommitmentForecastMonthItem | null>(
      (peak, current) => {
        if (current.totalAmount <= 0) {
          return peak;
        }
        if (!peak || current.totalAmount > peak.totalAmount) {
          return current;
        }
        return peak;
      },
      null,
    );

    return {
      startMonth,
      startYear,
      monthsCount,
      creditCardId,
      totalCommitted: this.roundMoney(totalCommittedDecimal),
      totalInstallments: this.roundMoney(totalInstallmentsDecimal),
      totalRecurring: this.roundMoney(totalRecurringDecimal),
      averageMonthly: this.roundMoney(averageMonthlyDecimal),
      peakMonth: peakMonthCandidate
        ? {
            month: peakMonthCandidate.month,
            year: peakMonthCandidate.year,
            totalAmount: peakMonthCandidate.totalAmount,
          }
        : null,
      months,
    };
  }

  private formatDueDateIso(dueDay: number, month: number, year: number): string {
    const clampedDay = clampDayToMonth(dueDay, month, year);
    return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  private formatClosingDateIso(
    card: Pick<CreditCardResponse, 'closingDay' | 'dueDay'>,
    invoiceMonth: number,
    invoiceYear: number,
  ): string {
    const closingPeriod =
      card.dueDay < card.closingDay
        ? addMonths({ month: invoiceMonth, year: invoiceYear }, -1)
        : { month: invoiceMonth, year: invoiceYear };
    const clampedDay = clampDayToMonth(
      card.closingDay,
      closingPeriod.month,
      closingPeriod.year,
    );
    return `${closingPeriod.year}-${String(closingPeriod.month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  }

  private roundMoney(value: Prisma.Decimal): number {
    return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
  }
}
