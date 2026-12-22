import { CalendarRange, LoaderCircle } from 'lucide-react';
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type DashboardCommitmentForecast } from '@/types/dashboard';
import {
  buildCommitmentForecastRows,
  formatShortMonthYear,
  getCommitmentShares,
  type CommitmentForecastChartRow,
} from '@/utils/commitmentForecast';

type CommitmentForecastCardProps = {
  data: DashboardCommitmentForecast | null;
  error: string | null;
  loading: boolean;
  onRetry: () => void;
  onSelectMonth?: (month: number, year: number) => void;
  subtitle?: string;
  title?: string;
  variant?: 'desktop' | 'mobile';
};

const INSTALLMENTS_COLOR = '#3b82f6';
const RECURRING_COLOR = '#a855f7';

function formatCompactAxisValue(value: number) {
  if (value === 0) {
    return '0';
  }

  if (Math.abs(value) >= 1000) {
    const scaled = value / 1000;
    const formatted = Number.isInteger(scaled)
      ? String(scaled)
      : scaled.toFixed(1).replace('.', ',');
    return `${formatted}k`;
  }

  return String(Math.round(value));
}

export function CommitmentForecastCard({
  data,
  error,
  loading,
  onRetry,
  onSelectMonth,
  subtitle = 'Projeção dos próximos 6 meses entre parcelas e assinaturas',
  title = 'Parcelômetro de 6 meses',
  variant = 'desktop',
}: CommitmentForecastCardProps) {
  const { formatCurrency } = usePreferences();
  const rows = useMemo(() => buildCommitmentForecastRows(data), [data]);
  const shares = useMemo(() => getCommitmentShares(data), [data]);
  const hasCommitments = (data?.totalCommitted ?? 0) > 0;

  if (variant === 'mobile') {
    return (
      <section
        className="space-y-2.5"
        aria-labelledby="mobile-commitment-forecast-title"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="mobile-commitment-forecast-title"
              className="text-base font-semibold text-app-text"
            >
              {title}
            </h2>
            <p className="text-xs text-app-muted">{subtitle}</p>
          </div>
          {!loading && !error && hasCommitments && data ? (
            <strong className="currency-compact shrink-0 text-sm font-bold text-app-text">
              {formatCurrency(data.totalCommitted)}
            </strong>
          ) : null}
        </div>

        {loading ? (
          <div
            className="space-y-3 rounded-2xl border border-app-border bg-app-surface p-3.5 shadow-md shadow-black/10"
            aria-label="Carregando parcelômetro de 6 meses"
          >
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="h-3 w-16 animate-pulse rounded-full bg-app-elevated" />
                  <div className="h-3 w-20 animate-pulse rounded-full bg-app-elevated" />
                </div>
                <div className="h-2 w-full animate-pulse rounded-full bg-app-elevated" />
              </div>
            ))}
          </div>
        ) : error ? (
          <EmptyState
            icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
            title="Não foi possível carregar o parcelômetro"
            description={error}
            action={
              <Button type="button" size="sm" onClick={onRetry}>
                Tentar novamente
              </Button>
            }
          />
        ) : hasCommitments && data ? (
          <div className="space-y-3 rounded-2xl border border-app-border bg-app-surface p-3.5 shadow-md shadow-black/10">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-app-border/70 pb-2.5 text-[0.72rem]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-app-muted">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: INSTALLMENTS_COLOR }}
                  />
                  Parcelas ({shares.installmentsPercent}%)
                </span>
                <span className="inline-flex items-center gap-1.5 text-app-muted">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: RECURRING_COLOR }}
                  />
                  Assinaturas ({shares.recurringPercent}%)
                </span>
              </div>
              <span className="currency-compact text-app-muted">
                Média {formatCurrency(data.averageMonthly)}/mês
              </span>
            </div>

            <div className="space-y-2">
              {rows.map((row) => {
                const isPeak =
                  data.peakMonth?.month === row.month &&
                  data.peakMonth?.year === row.year;
                const rowContent = (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 font-medium text-app-text">
                        <span>{row.shortLabel}</span>
                        {isPeak ? (
                          <span className="rounded-full bg-warning-surface px-1.5 py-0.5 text-[0.62rem] font-semibold text-warning-text">
                            Pico
                          </span>
                        ) : null}
                      </span>
                      <span className="currency-compact font-semibold text-app-text">
                        {formatCurrency(row.totalAmount)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-app-elevated">
                      {row.installmentsPercentOfMax > 0 ? (
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${row.installmentsPercentOfMax}%`,
                            backgroundColor: INSTALLMENTS_COLOR,
                          }}
                        />
                      ) : null}
                      {row.recurringPercentOfMax > 0 ? (
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${row.recurringPercentOfMax}%`,
                            backgroundColor: RECURRING_COLOR,
                          }}
                        />
                      ) : null}
                    </div>
                  </>
                );

                if (onSelectMonth) {
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => onSelectMonth(row.month, row.year)}
                      className="block min-h-[44px] w-full rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-app-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      {rowContent}
                    </button>
                  );
                }

                return (
                  <div key={row.key} className="py-1">
                    {rowContent}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<CalendarRange aria-hidden="true" className="h-5 w-5" />}
            title="Nenhum compromisso nos próximos 6 meses"
            description="Parcelas de cartão e assinaturas futuras aparecerão aqui."
          />
        )}
      </section>
    );
  }

  return (
    <section
      className="rounded-2xl border border-app-border bg-app-surface/75 p-4 shadow-lg shadow-black/15"
      aria-labelledby="desktop-commitment-forecast-title"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2
            id="desktop-commitment-forecast-title"
            className="text-base font-semibold text-app-text"
          >
            {title}
          </h2>
          <p className="mt-1 text-xs leading-5 text-app-muted">{subtitle}</p>
        </div>

        {!loading && !error && hasCommitments ? (
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-app-muted">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: INSTALLMENTS_COLOR }}
              />
              Parcelas ({shares.installmentsPercent}%)
            </span>
            <span className="inline-flex items-center gap-1.5 text-app-muted">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: RECURRING_COLOR }}
              />
              Assinaturas ({shares.recurringPercent}%)
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        {loading ? (
          <DesktopForecastSkeleton />
        ) : error ? (
          <div className="rounded-xl border border-app-border bg-app-bg/25">
            <EmptyState
              icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
              title="Não foi possível carregar o parcelômetro"
              description={error}
              action={
                <Button type="button" size="sm" onClick={onRetry}>
                  Tentar novamente
                </Button>
              }
            />
          </div>
        ) : hasCommitments && data ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-app-border bg-app-bg/35 px-3.5 py-2.5">
                <p className="text-[0.72rem] font-medium text-app-muted">
                  Total comprometido (6 meses)
                </p>
                <strong className="currency-value mt-1 block text-base font-bold text-app-text">
                  {formatCurrency(data.totalCommitted)}
                </strong>
              </div>
              <div className="rounded-xl border border-app-border bg-app-bg/35 px-3.5 py-2.5">
                <p className="text-[0.72rem] font-medium text-app-muted">
                  Média mensal comprometida
                </p>
                <strong className="currency-value mt-1 block text-base font-bold text-app-text">
                  {formatCurrency(data.averageMonthly)}
                </strong>
              </div>
              <div className="rounded-xl border border-app-border bg-app-bg/35 px-3.5 py-2.5">
                <p className="text-[0.72rem] font-medium text-app-muted">
                  Mês de maior peso
                </p>
                <strong className="currency-value mt-1 block text-base font-bold text-app-text">
                  {data.peakMonth
                    ? `${formatShortMonthYear(data.peakMonth.month, data.peakMonth.year)} · ${formatCurrency(data.peakMonth.totalAmount)}`
                    : '--'}
                </strong>
              </div>
            </div>

            <div
              className="h-60 w-full"
              role="img"
              aria-label="Gráfico de barras empilhadas do parcelômetro de 6 meses"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  accessibilityLayer
                  data={rows}
                  margin={{ top: 8, right: 12, bottom: 4, left: 4 }}
                >
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 3"
                    stroke="rgb(var(--color-border-default) / 0.55)"
                  />
                  <XAxis
                    dataKey="shortLabel"
                    axisLine={false}
                    tickLine={false}
                    tick={{
                      fill: 'rgb(var(--color-text-secondary))',
                      fontSize: 12,
                    }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={formatCompactAxisValue}
                    tick={{
                      fill: 'rgb(var(--color-text-secondary))',
                      fontSize: 11,
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgb(var(--color-bg-elevated) / 0.35)' }}
                    content={
                      <CommitmentForecastTooltip
                        formatCurrency={formatCurrency}
                      />
                    }
                  />
                  <Bar
                    dataKey="installmentsAmount"
                    name="Parcelas"
                    stackId="commitment"
                    fill={INSTALLMENTS_COLOR}
                    maxBarSize={44}
                    radius={[0, 0, 0, 0]}
                    isAnimationActive
                    animationDuration={220}
                    className={cn(onSelectMonth && 'cursor-pointer')}
                    onClick={(_barData, index) => {
                      if (!onSelectMonth || typeof index !== 'number') {
                        return;
                      }
                      const clicked = rows[index];
                      if (clicked) {
                        onSelectMonth(clicked.month, clicked.year);
                      }
                    }}
                  />
                  <Bar
                    dataKey="recurringAmount"
                    name="Assinaturas"
                    stackId="commitment"
                    fill={RECURRING_COLOR}
                    maxBarSize={44}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive
                    animationDuration={220}
                    className={cn(onSelectMonth && 'cursor-pointer')}
                    onClick={(_barData, index) => {
                      if (!onSelectMonth || typeof index !== 'number') {
                        return;
                      }
                      const clicked = rows[index];
                      if (clicked) {
                        onSelectMonth(clicked.month, clicked.year);
                      }
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <ul className="sr-only" aria-label="Valores do parcelômetro por mês">
              {rows.map((row) => (
                <li key={row.key}>
                  {row.fullLabel}: Parcelas {formatCurrency(row.installmentsAmount)},
                  Assinaturas {formatCurrency(row.recurringAmount)}, Total{' '}
                  {formatCurrency(row.totalAmount)}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-app-border bg-app-bg/25 px-6 text-center">
            <div>
              <CalendarRange
                aria-hidden="true"
                className="mx-auto h-6 w-6 text-app-muted"
              />
              <p className="mt-3 text-sm font-semibold text-app-text">
                Nenhum compromisso nos próximos 6 meses
              </p>
              <p className="mt-1 text-xs leading-5 text-app-muted">
                Quando você lançar compras parceladas ou assinaturas, a previsão
                mês a mês aparecerá aqui.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function CommitmentForecastTooltip({
  active,
  formatCurrency,
  payload,
}: {
  active?: boolean;
  formatCurrency: (value: number) => string;
  payload?: Array<{ payload?: CommitmentForecastChartRow }>;
}) {
  const item = payload?.[0]?.payload;

  if (!active || !item) {
    return null;
  }

  return (
    <div className="rounded-xl border border-app-border bg-app-surface px-3.5 py-2.5 text-xs shadow-xl shadow-black/25">
      <p className="font-semibold text-app-text">{item.fullLabel}</p>

      <div className="mt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-app-muted">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: INSTALLMENTS_COLOR }}
            />
            Parcelas ({item.installmentsCount})
          </span>
          <span className="currency-value font-semibold text-app-text">
            {formatCurrency(item.installmentsAmount)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-app-muted">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: RECURRING_COLOR }}
            />
            Assinaturas ({item.recurringCount})
          </span>
          <span className="currency-value font-semibold text-app-text">
            {formatCurrency(item.recurringAmount)}
          </span>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-4 border-t border-app-border pt-2">
        <span className="font-medium text-app-muted">Total do mês</span>
        <strong className="currency-value font-bold text-app-text">
          {formatCurrency(item.totalAmount)}
        </strong>
      </div>
    </div>
  );
}

function DesktopForecastSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-label="Carregando gráfico do parcelômetro de 6 meses"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="rounded-xl border border-app-border bg-app-bg/35 px-3.5 py-3"
          >
            <div className="h-3 w-28 animate-pulse rounded-full bg-app-elevated" />
            <div className="mt-2.5 h-5 w-24 animate-pulse rounded-full bg-app-elevated" />
          </div>
        ))}
      </div>
      <div className="flex h-48 items-end justify-around gap-4 rounded-xl border border-app-border/60 bg-app-bg/20 px-6 pb-4 pt-8">
        {[72, 54, 46, 38, 30, 24].map((heightPercent) => (
          <div
            key={heightPercent}
            className="w-10 animate-pulse rounded-t-md bg-app-elevated"
            style={{ height: `${heightPercent}%` }}
          />
        ))}
      </div>
    </div>
  );
}
