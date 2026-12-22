import { api } from '@/lib/api';
import {
  type DashboardCommitmentForecast,
  type DashboardCurrentInvoice,
  type DashboardMonthlyCategoryExpenses,
  type DashboardRecentTransaction,
  type DashboardSummary,
} from '@/types/dashboard';
import {
  type InstallmentStatus,
  type PaymentMethod,
  type Transaction,
} from '@/types/transaction';
import { type ApiResponse, unwrapResponseData } from '@/utils/apiResponse';
import { getCardLogo } from '@/utils/cardBrand';

const defaultColor = '#22c55e';

const paymentMethodLabel: Record<PaymentMethod, string> = {
  CREDIT_CARD: 'Cartão de crédito',
  DEBIT: 'Débito',
  CASH: 'Dinheiro',
  PIX: 'Pix',
  OTHER: 'Outro',
};

type ApiDashboardInvoiceSummary = {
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

type ApiDashboardSummaryResponse = {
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
    nextInvoice: {
      creditCardId: string;
      cardName: string;
      cardColor: string | null;
      openAmount: number;
      dueDate: string;
      month: number;
      year: number;
    } | null;
  };
  currentInvoices: ApiDashboardInvoiceSummary[];
  expensesByCategory: DashboardMonthlyCategoryExpenses;
  recentTransactions: Transaction[];
};

function formatIsoDateToBr(value: string) {
  const [date] = value.split('T');
  const [year, month, day] = date.split('-');

  if (!year || !month || !day) {
    return value;
  }

  return `${day}/${month}/${year}`;
}

function getPaymentLabel(transaction: Transaction) {
  if (transaction.creditCard?.name) {
    return transaction.creditCard.name;
  }

  return paymentMethodLabel[transaction.paymentMethod] ?? transaction.paymentMethod;
}

function toDashboardTransaction(
  transaction: Transaction,
): DashboardRecentTransaction {
  const isExpense = transaction.transactionType === 'EXPENSE';

  return {
    id: transaction.id,
    description: transaction.description,
    categoryName: transaction.category?.name ?? 'Categoria',
    categoryIcon: transaction.category?.icon,
    categoryColor: transaction.category?.color,
    paymentLabel: getPaymentLabel(transaction),
    dateLabel: formatIsoDateToBr(transaction.purchaseDate),
    amount: isExpense ? -Math.abs(transaction.amount) : Math.abs(transaction.amount),
    transactionType: transaction.transactionType,
    paymentMethod: transaction.paymentMethod,
  };
}

function toDashboardInvoice(
  invoice: ApiDashboardInvoiceSummary,
): DashboardCurrentInvoice {
  return {
    id: invoice.id,
    creditCardId: invoice.creditCardId,
    cardName: invoice.cardName,
    cardLogo: getCardLogo(invoice.cardName) || 'CC',
    cardColor: invoice.cardColor || defaultColor,
    status: invoice.status,
    total: invoice.total,
    openAmount: invoice.openAmount,
    paidAmount: invoice.paidAmount,
    canceledAmount: 0,
    dueDate: formatIsoDateToBr(invoice.dueDate),
    closingDate: formatIsoDateToBr(invoice.closingDate),
    limit: invoice.limit,
    usedLimit: invoice.usedLimit,
    availableLimit: invoice.availableLimit,
    usedPercentage: invoice.usedPercentage,
    month: invoice.month,
    year: invoice.year,
  };
}

export async function getDashboardSummary(params?: {
  month?: number;
  year?: number;
}): Promise<DashboardSummary> {
  const response = await api.get<ApiResponse<ApiDashboardSummaryResponse>>(
    '/dashboard/summary',
    {
      params,
    },
  );
  const data = unwrapResponseData(response.data);

  return {
    month: data.month,
    year: data.year,
    kpis: {
      ...data.kpis,
      nextInvoice: data.kpis.nextInvoice
        ? {
            ...data.kpis.nextInvoice,
            cardColor: data.kpis.nextInvoice.cardColor || defaultColor,
            dueDate: formatIsoDateToBr(data.kpis.nextInvoice.dueDate),
          }
        : null,
    },
    currentInvoices: data.currentInvoices.map(toDashboardInvoice),
    expensesByCategory: data.expensesByCategory,
    recentTransactions: data.recentTransactions.map(toDashboardTransaction),
  };
}

export async function getDashboardMonthlyCategoryExpenses(
  month: number,
  year: number,
) {
  const response = await api.get<ApiResponse<DashboardMonthlyCategoryExpenses>>(
    '/transactions/monthly-expenses-by-category',
    {
      params: { month, year },
    },
  );

  return unwrapResponseData(response.data);
}

export async function getDashboardCommitmentForecast(params?: {
  month?: number;
  year?: number;
  months?: number;
  creditCardId?: string;
}): Promise<DashboardCommitmentForecast> {
  const response = await api.get<ApiResponse<DashboardCommitmentForecast>>(
    '/dashboard/commitment-forecast',
    {
      params,
    },
  );

  return unwrapResponseData(response.data);
}
