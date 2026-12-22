import { describe, expect, it } from 'vitest';

import { type DashboardCommitmentForecast } from '@/types/dashboard';
import {
  buildCommitmentForecastRows,
  formatFullMonthYear,
  formatShortMonthYear,
  getCommitmentShares,
} from './commitmentForecast';

const sampleForecast: DashboardCommitmentForecast = {
  startMonth: 12,
  startYear: 2026,
  monthsCount: 3,
  creditCardId: null,
  totalCommitted: 1500,
  totalInstallments: 900,
  totalRecurring: 600,
  averageMonthly: 500,
  peakMonth: {
    month: 12,
    year: 2026,
    totalAmount: 1000,
  },
  months: [
    {
      month: 12,
      year: 2026,
      installmentsAmount: 600,
      installmentsCount: 3,
      recurringAmount: 400,
      recurringCount: 2,
      totalAmount: 1000,
    },
    {
      month: 1,
      year: 2027,
      installmentsAmount: 300,
      installmentsCount: 1,
      recurringAmount: 200,
      recurringCount: 1,
      totalAmount: 500,
    },
    {
      month: 2,
      year: 2027,
      installmentsAmount: 0,
      installmentsCount: 0,
      recurringAmount: 0,
      recurringCount: 0,
      totalAmount: 0,
    },
  ],
};

describe('commitmentForecast utils', () => {
  it('formats short and full month/year labels in pt-BR', () => {
    expect(formatShortMonthYear(12, 2026)).toBe('Dez/26');
    expect(formatShortMonthYear(1, 2027)).toBe('Jan/27');
    expect(formatFullMonthYear(2, 2027)).toBe('Fevereiro de 2027');
  });

  it('builds normalized rows relative to the peak month total', () => {
    const rows = buildCommitmentForecastRows(sampleForecast);

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      key: '2026-12',
      shortLabel: 'Dez/26',
      installmentsPercentOfMax: 60,
      recurringPercentOfMax: 40,
    });
    expect(rows[1]).toMatchObject({
      key: '2027-01',
      shortLabel: 'Jan/27',
      installmentsPercentOfMax: 30,
      recurringPercentOfMax: 20,
    });
    expect(rows[2]).toMatchObject({
      installmentsPercentOfMax: 0,
      recurringPercentOfMax: 0,
    });
  });

  it('computes installments vs recurring shares safely', () => {
    expect(getCommitmentShares(sampleForecast)).toEqual({
      installmentsPercent: 60,
      recurringPercent: 40,
    });
    expect(getCommitmentShares(null)).toEqual({
      installmentsPercent: 0,
      recurringPercent: 0,
    });
  });
});
