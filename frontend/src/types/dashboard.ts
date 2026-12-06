import { type InstallmentStatus, type PaymentMethod, type TransactionType } from './transaction';

export type DashboardCurrentInvoice = {
  id: string;
  creditCardId: string;
  cardName: string;
  cardLogo: string;
  cardColor: string;
  status: InstallmentStatus;
  total: number;
  openAmount: number;
  paidAmount: number;
  canceledAmount: number;
  dueDate: string;
  closingDate: string;
  limit: number;
  usedPercentage: number;
  month: number;
  year: number;
};

export type DashboardRecentTransaction = {
  id: string;
  description: string;
  categoryName: string;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  paymentLabel: string;
  dateLabel: string;
  amount: number;
  transactionType: TransactionType;
  paymentMethod: PaymentMethod;
};

export type DashboardMonthlySubcategoryExpense = {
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

export type DashboardMonthlyCategoryExpense = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  amount: number;
  percentage: number;
  subcategories: DashboardMonthlySubcategoryExpense[];
};

export type DashboardMonthlyCategoryExpenses = {
  month: number;
  year: number;
  total: number;
  categories: DashboardMonthlyCategoryExpense[];
};
