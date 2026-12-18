import { isAxiosError } from 'axios';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/hooks/useAuth';
import { useDashboardSummaryQuery } from '@/hooks/useDashboardQuery';
import { getCurrentMonthYear } from '@/utils/invoiceCycle';

function getApiErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    const responseMessage = error.response?.data?.message;

    if (!error.response) {
      return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
    }

    if (Array.isArray(responseMessage)) {
      return responseMessage.join(' ');
    }

    if (typeof responseMessage === 'string' && responseMessage.trim()) {
      return responseMessage;
    }

    if (error.response?.status === 401) {
      return 'Sua sessão expirou. Entre novamente para acessar seu dashboard.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Não foi possível concluir a ação. Tente novamente em instantes.';
}

type UseDashboardPageDataOptions = {
  enableCategoryExpenses?: boolean;
};

export function useDashboardPageData(
  _options: UseDashboardPageDataOptions = {},
) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const fallbackMonthYear = useMemo(() => getCurrentMonthYear(), []);
  const summaryQuery = useDashboardSummaryQuery();

  const summary = summaryQuery.data ?? null;
  const currentMonthYear = summary
    ? { month: summary.month, year: summary.year }
    : fallbackMonthYear;
  const summaryError = summaryQuery.isError
    ? getApiErrorMessage(summaryQuery.error)
    : null;

  return {
    currentMonthYear,
    kpis: summary?.kpis ?? null,
    invoices: summary?.currentInvoices ?? [],
    invoiceError: summaryError,
    invoicesLoading: summaryQuery.isPending,
    monthlyCategoryExpenses: summary?.expensesByCategory ?? null,
    monthlyCategoryExpensesError: summaryError,
    monthlyCategoryExpensesLoading: summaryQuery.isPending,
    onAddCard: () => navigate('/credit-cards'),
    onNewPurchase: () => navigate('/transactions/new'),
    onRetryInvoices: () => void summaryQuery.refetch(),
    onRetryMonthlyCategoryExpenses: () => void summaryQuery.refetch(),
    onRetryTransactions: () => void summaryQuery.refetch(),
    photoUrl: user?.photoURL,
    transactions: summary?.recentTransactions ?? [],
    transactionsError: summaryError,
    transactionsLoading: summaryQuery.isPending,
    userEmail: user?.email,
    userName: user?.displayName,
  };
}

export type DashboardPageData = ReturnType<typeof useDashboardPageData>;
