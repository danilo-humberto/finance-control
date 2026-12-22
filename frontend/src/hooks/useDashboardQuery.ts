import { useQuery } from '@tanstack/react-query';

import {
  getDashboardCommitmentForecast,
  getDashboardMonthlyCategoryExpenses,
  getDashboardSummary,
} from '@/services/dashboardService';
import { queryKeys } from '@/lib/queryKeys';

const dashboardStaleTime = 60 * 1000;

export function useDashboardSummaryQuery(month?: number, year?: number) {
  return useQuery({
    queryKey: queryKeys.dashboard.summary(month, year),
    queryFn: () => getDashboardSummary(month && year ? { month, year } : undefined),
    staleTime: dashboardStaleTime,
  });
}

export function useCommitmentForecastQuery(
  params?: {
    month?: number;
    year?: number;
    months?: number;
    creditCardId?: string;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.dashboard.commitmentForecast(params),
    queryFn: () => getDashboardCommitmentForecast(params),
    enabled,
    staleTime: dashboardStaleTime,
  });
}

export function useDashboardMonthlyCategoryExpensesQuery(
  month: number,
  year: number,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.dashboard.monthlyCategoryExpenses(month, year),
    queryFn: () => getDashboardMonthlyCategoryExpenses(month, year),
    enabled,
    staleTime: dashboardStaleTime,
  });
}
