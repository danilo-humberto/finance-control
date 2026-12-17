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
import { QueryDashboardSummaryDto } from './dto/query-dashboard-summary.dto';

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
