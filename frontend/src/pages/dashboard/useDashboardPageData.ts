import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/hooks/useAuth';
import { useDashboardSummaryQuery } from '@/hooks/useDashboardQuery';
import { getApiErrorMessage } from '@/utils/apiError';
import { getCurrentMonthYear } from '@/utils/invoiceCycle';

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
    ? getApiErrorMessage(summaryQuery.error, {
        unauthorizedMessage:
          'Sua sessão expirou. Entre novamente para acessar seu dashboard.',
      })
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
