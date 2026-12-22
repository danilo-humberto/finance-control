import {
  Prisma,
  type Category,
  type CreditCard,
  type Installment,
  type Transaction,
} from '@prisma/client';

export type CategoryResponse = Omit<Category, 'userId'>;

export type CreditCardResponse = Omit<CreditCard, 'limitAmount' | 'userId'> & {
  limitAmount: number;
};

export type InstallmentResponse = Omit<Installment, 'amount' | 'userId'> & {
  amount: number;
};

export type TransactionListWithRelations = Transaction & {
  category: Category;
  subcategory: Category | null;
  creditCard: CreditCard | null;
};

export type TransactionWithRelations = TransactionListWithRelations & {
  installments: Installment[];
};

export type TransactionResponse = Omit<Transaction, 'amount' | 'userId'> & {
  amount: number;
  category: CategoryResponse;
  subcategory: CategoryResponse | null;
  creditCard: CreditCardResponse | null;
  installments: InstallmentResponse[];
};

export type TransactionsSummaryResponse = {
  income: number;
  expense: number;
  balance: number;
};

export type PaginatedTransactionsResponse = {
  items: TransactionResponse[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  summary: TransactionsSummaryResponse;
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

export const TRANSACTION_LIST_INCLUDE = {
  category: true,
  subcategory: true,
  creditCard: true,
} satisfies Prisma.TransactionInclude;

export const TRANSACTION_DETAIL_INCLUDE = {
  category: true,
  subcategory: true,
  creditCard: true,
  installments: {
    orderBy: {
      installmentNumber: 'asc',
    },
  },
} satisfies Prisma.TransactionInclude;
