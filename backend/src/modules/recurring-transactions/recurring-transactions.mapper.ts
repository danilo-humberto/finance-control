import { Prisma, type Category, type CreditCard } from '@prisma/client';

import type {
  CategoryResponse,
  CreditCardResponse,
  RecurringTransactionResponse,
  RecurringTransactionWithRelations,
} from './recurring-transactions.types';

export function toMoneyDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
}

export function decimalToNumber(value: Prisma.Decimal): number {
  return value.toNumber();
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

export function mapRecurringTransaction(
  item: RecurringTransactionWithRelations,
): RecurringTransactionResponse {
  return {
    id: item.id,
    creditCardId: item.creditCardId,
    categoryId: item.categoryId,
    subcategoryId: item.subcategoryId,
    description: item.description,
    amount: decimalToNumber(item.amount),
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
    category: mapCategory(item.category),
    subcategory: item.subcategory ? mapCategory(item.subcategory) : null,
    creditCard: mapCreditCard(item.creditCard),
  };
}
