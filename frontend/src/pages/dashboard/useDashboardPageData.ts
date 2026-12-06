import { isAxiosError } from 'axios';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/hooks/useAuth';
import {
  useDashboardInvoicesQuery,
  useDashboardMonthlyCategoryExpensesQuery,
  useDashboardRecentTransactionsQuery,
} from '@/hooks/useDashboardQuery';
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
  options: UseDashboardPageDataOptions = {},
) {
  const { enableCategoryExpenses = false } = options;
  const navigate = useNavigate();
  const { user } = useAuth();
  const currentMonthYear = useMemo(() => getCurrentMonthYear(), []);
  const invoicesQuery = useDashboardInvoicesQuery();
  const recentTransactionsQuery = useDashboardRecentTransactionsQuery();
  const monthlyCategoryExpensesQuery = useDashboardMonthlyCategoryExpensesQuery(
    currentMonthYear.month,
    currentMonthYear.year,
    enableCategoryExpenses,
  );

  const invoices = invoicesQuery.data ?? [];
  const transactions = recentTransactionsQuery.data ?? [];
  const invoiceError = invoicesQuery.isError
    ? getApiErrorMessage(invoicesQuery.error)
    : null;
  const transactionsError = recentTransactionsQuery.isError
    ? getApiErrorMessage(recentTransactionsQuery.error)
    : null;
  const monthlyCategoryExpensesError = monthlyCategoryExpensesQuery.isError
    ? getApiErrorMessage(monthlyCategoryExpensesQuery.error)
    : null;

  return {
    currentMonthYear,
    invoices,
    invoiceError,
    invoicesLoading: invoicesQuery.isPending,
    monthlyCategoryExpenses: monthlyCategoryExpensesQuery.data ?? null,
    monthlyCategoryExpensesError,
    monthlyCategoryExpensesLoading:
      enableCategoryExpenses && monthlyCategoryExpensesQuery.isPending,
    onAddCard: () => navigate('/credit-cards'),
    onNewPurchase: () => navigate('/transactions/new'),
    onRetryInvoices: () => void invoicesQuery.refetch(),
    onRetryMonthlyCategoryExpenses: () =>
      void monthlyCategoryExpensesQuery.refetch(),
    onRetryTransactions: () => void recentTransactionsQuery.refetch(),
    photoUrl: user?.photoURL,
    transactions,
    transactionsError,
    transactionsLoading: recentTransactionsQuery.isPending,
    userEmail: user?.email,
    userName: user?.displayName,
  };
}

export type DashboardPageData = ReturnType<typeof useDashboardPageData>;
