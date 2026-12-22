import {
  InstallmentStatus,
  PaymentMethod,
  Prisma,
  type Category,
  type CreditCard,
  type Installment,
} from '@prisma/client';

import type {
  CategoryResponse,
  CreditCardResponse,
  InstallmentResponse,
  TransactionListWithRelations,
  TransactionResponse,
  TransactionWithRelations,
} from './transactions.types';

export function toMoneyDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
}

export function decimalToNumber(value: Prisma.Decimal): number {
  return value.toNumber();
}

export function decimalToRoundedNumber(value: Prisma.Decimal): number {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

export function calculatePercentage(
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

export function calculateInvoiceDate(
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

export function shouldRebuildInstallments(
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

export function buildInstallments(params: {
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
    const invoiceDate = calculateInvoiceDate(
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

export function mapCategory(category: Category): CategoryResponse {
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

export function mapCreditCard(
  creditCard: CreditCard | null,
): CreditCardResponse | null {
  if (!creditCard) {
    return null;
  }

  return {
    id: creditCard.id,
    name: creditCard.name,
    lastFourDigits: creditCard.lastFourDigits,
    limitAmount: decimalToNumber(creditCard.limitAmount),
    closingDay: creditCard.closingDay,
    dueDay: creditCard.dueDay,
    color: creditCard.color,
    isActive: creditCard.isActive,
    createdAt: creditCard.createdAt,
    updatedAt: creditCard.updatedAt,
  };
}

export function mapInstallment(installment: Installment): InstallmentResponse {
  return {
    id: installment.id,
    transactionId: installment.transactionId,
    creditCardId: installment.creditCardId,
    amount: decimalToNumber(installment.amount),
    installmentNumber: installment.installmentNumber,
    totalInstallments: installment.totalInstallments,
    invoiceMonth: installment.invoiceMonth,
    invoiceYear: installment.invoiceYear,
    status: installment.status,
    createdAt: installment.createdAt,
    updatedAt: installment.updatedAt,
  };
}

export function mapTransactionListItem(
  transaction: TransactionListWithRelations,
): TransactionResponse {
  return {
    id: transaction.id,
    creditCardId: transaction.creditCardId,
    categoryId: transaction.categoryId,
    subcategoryId: transaction.subcategoryId,
    recurringTransactionId: transaction.recurringTransactionId,
    description: transaction.description,
    amount: decimalToNumber(transaction.amount),
    transactionType: transaction.transactionType,
    paymentMethod: transaction.paymentMethod,
    purchaseDate: transaction.purchaseDate,
    installmentsCount: transaction.installmentsCount,
    invoiceStartMonth: transaction.invoiceStartMonth,
    invoiceStartYear: transaction.invoiceStartYear,
    notes: transaction.notes,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
    category: mapCategory(transaction.category),
    subcategory: transaction.subcategory
      ? mapCategory(transaction.subcategory)
      : null,
    creditCard: mapCreditCard(transaction.creditCard),
    installments: [],
  };
}

export function mapTransaction(
  transaction: TransactionWithRelations,
): TransactionResponse {
  return {
    id: transaction.id,
    creditCardId: transaction.creditCardId,
    categoryId: transaction.categoryId,
    subcategoryId: transaction.subcategoryId,
    recurringTransactionId: transaction.recurringTransactionId,
    description: transaction.description,
    amount: decimalToNumber(transaction.amount),
    transactionType: transaction.transactionType,
    paymentMethod: transaction.paymentMethod,
    purchaseDate: transaction.purchaseDate,
    installmentsCount: transaction.installmentsCount,
    invoiceStartMonth: transaction.invoiceStartMonth,
    invoiceStartYear: transaction.invoiceStartYear,
    notes: transaction.notes,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
    category: mapCategory(transaction.category),
    subcategory: transaction.subcategory
      ? mapCategory(transaction.subcategory)
      : null,
    creditCard: mapCreditCard(transaction.creditCard),
    installments: transaction.installments.map((installment) =>
      mapInstallment(installment),
    ),
  };
}
