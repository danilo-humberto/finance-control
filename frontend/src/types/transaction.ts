import { type Category } from './category';
import { type CreditCard } from './credit-card';

export type TransactionType = 'EXPENSE' | 'INCOME';

export type PaymentMethod = 'CREDIT_CARD' | 'DEBIT' | 'CASH' | 'PIX' | 'OTHER';

export type InstallmentStatus = 'OPEN' | 'PAID' | 'CANCELED';

export type CreateTransactionPayload = {
  description: string;
  amount: number;
  transactionType: TransactionType;
  paymentMethod: PaymentMethod;
  purchaseDate: string;
  categoryId: string;
  subcategoryId?: string | null;
  creditCardId?: string;
  installmentsCount?: number;
  invoiceStartMonth?: number;
  invoiceStartYear?: number;
  notes?: string;
};

export type Transaction = {
  id: string;
  description: string;
  amount: number;
  transactionType: TransactionType;
  paymentMethod: PaymentMethod;
  purchaseDate: string;
  categoryId: string;
  subcategoryId?: string | null;
  creditCardId?: string | null;
  recurringTransactionId?: string | null;
  installmentsCount: number;
  invoiceStartMonth?: number | null;
  invoiceStartYear?: number | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  category?: Category;
  subcategory?: Category | null;
  creditCard?: CreditCard | null;
  installments?: TransactionInstallment[];
};

export type TransactionInstallment = {
  id: string;
  transactionId: string;
  creditCardId?: string | null;
  recurringTransactionId?: string | null;
  amount: number;
  installmentNumber: number;
  totalInstallments: number;
  invoiceMonth: number;
  invoiceYear: number;
  status: InstallmentStatus;
  createdAt?: string;
  updatedAt?: string;
};

export type TransactionFilters = {
  categoryId?: string;
  subcategoryId?: string;
  creditCardId?: string;
  paymentMethod?: PaymentMethod;
  transactionType?: TransactionType;
  search?: string;
  includeFuture?: boolean;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
};

export type TransactionsPaginationMeta = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type TransactionsSummaryResponse = {
  income: number;
  expense: number;
  balance: number;
};

export type PaginatedTransactionsResponse = {
  items: Transaction[];
  meta: TransactionsPaginationMeta;
  summary?: TransactionsSummaryResponse;
};

export type UpdateTransactionPayload = Partial<CreateTransactionPayload>;
