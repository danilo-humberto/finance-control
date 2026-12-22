import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '@/hooks/useAuth';
import {
  useCommitmentForecastQuery,
  useDashboardSummaryQuery,
} from '@/hooks/useDashboardQuery';
import { getApiErrorMessage } from '@/utils/apiError';
import {
  addMonthsToMonthYear,
  getCurrentMonthYear,
} from '@/utils/invoiceCycle';

type UseDashboardPageDataOptions = {
  enableCategoryExpenses?: boolean;
};

export function useDashboardPageData(
  _options: UseDashboardPageDataOptions = {},
) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const initialMonthYear = useMemo(() => getCurrentMonthYear(), []);
  const [selectedMonthYear, setSelectedMonthYear] = useState(initialMonthYear);
  const summaryQuery = useDashboardSummaryQuery(
    selectedMonthYear.month,
    selectedMonthYear.year,
  );
  const commitmentForecastQuery = useCommitmentForecastQuery({
    month: selectedMonthYear.month,
    year: selectedMonthYear.year,
    months: 6,
  });

  const summary = summaryQuery.data ?? null;
  const currentMonthYear = summary
    ? { month: summary.month, year: summary.year }
    : selectedMonthYear;
  const isCurrentMonth =
    selectedMonthYear.month === initialMonthYear.month &&
    selectedMonthYear.year === initialMonthYear.year;

  const onPreviousMonth = useCallback(() => {
    setSelectedMonthYear((current) => addMonthsToMonthYear(current, -1));
  }, []);

  const onNextMonth = useCallback(() => {
    setSelectedMonthYear((current) => addMonthsToMonthYear(current, 1));
  }, []);

  const onResetCurrentMonth = useCallback(() => {
    setSelectedMonthYear(initialMonthYear);
  }, [initialMonthYear]);

  const onSelectForecastMonth = useCallback((month: number, year: number) => {
    setSelectedMonthYear({ month, year });
  }, []);

  const summaryError = summaryQuery.isError
    ? getApiErrorMessage(summaryQuery.error, {
        unauthorizedMessage:
          'Sua sessão expirou. Entre novamente para acessar seu dashboard.',
      })
    : null;

  const commitmentForecastError = commitmentForecastQuery.isError
    ? getApiErrorMessage(commitmentForecastQuery.error)
    : null;

  return {
    commitmentForecast: commitmentForecastQuery.data ?? null,
    commitmentForecastError,
    commitmentForecastLoading: commitmentForecastQuery.isPending,
    currentMonthYear,
    isCurrentMonth,
    kpis: summary?.kpis ?? null,
    invoices: summary?.currentInvoices ?? [],
    invoiceError: summaryError,
    invoicesLoading: summaryQuery.isPending,
    monthlyCategoryExpenses: summary?.expensesByCategory ?? null,
    monthlyCategoryExpensesError: summaryError,
    monthlyCategoryExpensesLoading: summaryQuery.isPending,
    onAddCard: () => navigate('/credit-cards'),
    onNewPurchase: () => navigate('/transactions/new'),
    onNextMonth,
    onPreviousMonth,
    onResetCurrentMonth,
    onRetryCommitmentForecast: () => void commitmentForecastQuery.refetch(),
    onRetryInvoices: () => void summaryQuery.refetch(),
    onRetryMonthlyCategoryExpenses: () => void summaryQuery.refetch(),
    onRetryTransactions: () => void summaryQuery.refetch(),
    onSelectForecastMonth,
    photoUrl: user?.photoURL,
    selectedMonthYear,
    transactions: summary?.recentTransactions ?? [],
    transactionsError: summaryError,
    transactionsLoading: summaryQuery.isPending,
    userEmail: user?.email,
    userName: user?.displayName,
  };
}

export type DashboardPageData = ReturnType<typeof useDashboardPageData>;
