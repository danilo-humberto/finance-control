import {
  type CommitmentForecastMonthItem,
  type DashboardCommitmentForecast,
} from '@/types/dashboard';

const shortMonthNames = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

const fullMonthNames = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export type CommitmentForecastChartRow = CommitmentForecastMonthItem & {
  key: string;
  shortLabel: string;
  fullLabel: string;
  installmentsPercentOfMax: number;
  recurringPercentOfMax: number;
};

export function formatShortMonthYear(month: number, year: number): string {
  const monthLabel = shortMonthNames[month - 1] ?? String(month).padStart(2, '0');
  const shortYear = String(year).slice(-2);

  return `${monthLabel}/${shortYear}`;
}

export function formatFullMonthYear(month: number, year: number): string {
  const monthLabel = fullMonthNames[month - 1] ?? String(month).padStart(2, '0');

  return `${monthLabel} de ${year}`;
}

export function buildCommitmentForecastRows(
  forecast: DashboardCommitmentForecast | null,
): CommitmentForecastChartRow[] {
  if (!forecast || forecast.months.length === 0) {
    return [];
  }

  const maxTotal = forecast.months.reduce(
    (max, item) => (item.totalAmount > max ? item.totalAmount : max),
    0,
  );

  return forecast.months.map((item) => {
    const installmentsPercentOfMax =
      maxTotal > 0 ? (item.installmentsAmount / maxTotal) * 100 : 0;
    const recurringPercentOfMax =
      maxTotal > 0 ? (item.recurringAmount / maxTotal) * 100 : 0;

    return {
      ...item,
      key: `${item.year}-${String(item.month).padStart(2, '0')}`,
      shortLabel: formatShortMonthYear(item.month, item.year),
      fullLabel: formatFullMonthYear(item.month, item.year),
      installmentsPercentOfMax,
      recurringPercentOfMax,
    };
  });
}

export function getCommitmentShares(forecast: DashboardCommitmentForecast | null) {
  if (!forecast || forecast.totalCommitted <= 0) {
    return {
      installmentsPercent: 0,
      recurringPercent: 0,
    };
  }

  const installmentsPercent = Math.round(
    (forecast.totalInstallments / forecast.totalCommitted) * 100,
  );
  const recurringPercent = Math.max(0, 100 - installmentsPercent);

  return {
    installmentsPercent,
    recurringPercent,
  };
}
