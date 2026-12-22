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
  usedLimit: number;
  availableLimit: number;
  usedPercentage: number;
  month: number;
  year: number;
};

export type DashboardNextInvoice = {
  creditCardId: string;
  cardName: string;
  cardColor: string;
  openAmount: number;
  dueDate: string;
  month: number;
  year: number;
};

export type DashboardKpis = {
  openInvoicesTotal: number;
  committedLimitTotal: number;
  totalCreditLimit: number;
  committedLimitPercentage: number;
  monthlyExpenses: number;
  previousMonthExpenses: number;
  monthlyExpensesChangePercent: number | null;
  monthlyIncome: number;
  monthlyBalance: number;
  nextInvoice: DashboardNextInvoice | null;
};

export type DashboardSummary = {
  month: number;
  year: number;
  kpis: DashboardKpis;
  currentInvoices: DashboardCurrentInvoice[];
  expensesByCategory: DashboardMonthlyCategoryExpenses;
  recentTransactions: DashboardRecentTransaction[];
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

export type CommitmentForecastMonthItem = {
  month: number;
  year: number;
  installmentsAmount: number;
  installmentsCount: number;
  recurringAmount: number;
  recurringCount: number;
  totalAmount: number;
};

export type DashboardCommitmentForecast = {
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
