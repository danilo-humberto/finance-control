import {
  Prisma,
  type Category,
  type CreditCard,
  type RecurringTransaction,
  type Transaction,
} from '@prisma/client';

export type CategoryResponse = Omit<Category, 'userId'>;

export type CreditCardResponse = Omit<CreditCard, 'limitAmount' | 'userId'> & {
  limitAmount: number;
};

export type RecurringTransactionWithRelations = RecurringTransaction & {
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

export type PrismaClientLike = Prisma.TransactionClient | Prisma.DefaultPrismaClient;

export const DEFAULT_MATERIALIZATION_MONTHS = 12;
export const MAX_LAZY_MATERIALIZATION_MONTHS_AHEAD = 60;

export const RECURRING_TRANSACTION_INCLUDE = {
  category: true,
  subcategory: true,
  creditCard: true,
} satisfies Prisma.RecurringTransactionInclude;
