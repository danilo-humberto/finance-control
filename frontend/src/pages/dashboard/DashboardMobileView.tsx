import {
  CreditCard,
  DollarSign,
  FileText,
  LoaderCircle,
  PieChart,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { CommitmentForecastCard } from '@/components/dashboard/CommitmentForecastCard';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { InvoiceCarousel } from '@/components/dashboard/InvoiceCarousel';
import { RecentTransactions } from '@/components/dashboard/RecentTransactions';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type DashboardMonthlyCategoryExpenses } from '@/types/dashboard';
import {
  formatMonthYearLabel,
  getFallbackCategoryColor,
} from '@/utils/monthlyCategoryChart';
import { getLimitUsageTone } from '@/utils/semanticColors';

import { type DashboardPageData } from './useDashboardPageData';

type DashboardMobileViewProps = DashboardPageData;

type MobileKpiCard = {
  id: string;
  title: string;
  value: string;
  helper: string;
  helperClassName?: string;
  valueClassName?: string;
  tone: 'default' | 'success' | 'warning' | 'danger';
  icon: LucideIcon;
};

const changePercentFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});

function clampPercentage(value: number) {
  return Math.min(Math.max(Math.round(value), 0), 100);
}

function formatMonthlyChangeHelper(
  changePercent: number | null,
  previousMonthExpenses: number,
  monthlyExpenses: number,
) {
  if (changePercent === null) {
    if (previousMonthExpenses === 0 && monthlyExpenses > 0) {
      return 'Sem gastos no mês anterior';
    }

    return 'Sem comparativo anterior';
  }

  if (Math.abs(changePercent) < 0.05) {
    return 'Igual ao mês anterior';
  }

  const sign = changePercent > 0 ? '+' : '-';
  return `${sign}${changePercentFormatter.format(Math.abs(changePercent))}% vs mês anterior`;
}

export function DashboardMobileView({
  commitmentForecast,
  commitmentForecastError,
  commitmentForecastLoading,
  currentMonthYear,
  invoices,
  invoiceError,
  invoicesLoading,
  kpis,
  monthlyCategoryExpenses,
  monthlyCategoryExpensesError,
  monthlyCategoryExpensesLoading,
  onAddCard,
  onRetryCommitmentForecast,
  onRetryInvoices,
  onRetryMonthlyCategoryExpenses,
  onRetryTransactions,
  photoUrl,
  transactions,
  transactionsError,
  transactionsLoading,
  userEmail,
  userName,
}: DashboardMobileViewProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();

  const totalOpen =
    kpis?.openInvoicesTotal ??
    invoices.reduce((total, invoice) => total + invoice.openAmount, 0);
  const openInvoicesCount = invoices.filter(
    (invoice) => invoice.openAmount > 0,
  ).length;
  const committedLimitTotal =
    kpis?.committedLimitTotal ??
    invoices.reduce((total, invoice) => total + invoice.usedLimit, 0);
  const totalLimit =
    kpis?.totalCreditLimit ??
    invoices.reduce((total, invoice) => total + invoice.limit, 0);
  const usedLimitPercentage =
    kpis?.committedLimitPercentage ??
    (totalLimit > 0
      ? clampPercentage((committedLimitTotal / totalLimit) * 100)
      : 0);
  const limitTone = getLimitUsageTone(usedLimitPercentage);
  const limitSummaryTone: MobileKpiCard['tone'] =
    usedLimitPercentage >= 90
      ? 'danger'
      : usedLimitPercentage >= 70
        ? 'warning'
        : 'default';

  const nextInvoice = kpis?.nextInvoice ?? null;
  const monthlyExpenses =
    kpis?.monthlyExpenses ?? monthlyCategoryExpenses?.total ?? 0;
  const previousMonthExpenses = kpis?.previousMonthExpenses ?? 0;
  const monthlyExpensesChangePercent =
    kpis?.monthlyExpensesChangePercent ?? null;
  const monthlyExpensesTone: MobileKpiCard['tone'] =
    monthlyExpensesChangePercent === null ||
    Math.abs(monthlyExpensesChangePercent) < 0.05
      ? 'default'
      : monthlyExpensesChangePercent > 0
        ? 'danger'
        : 'success';
  const monthlyExpensesIcon =
    monthlyExpensesChangePercent !== null && monthlyExpensesChangePercent < 0
      ? TrendingDown
      : monthlyExpensesChangePercent !== null &&
          monthlyExpensesChangePercent > 0
        ? TrendingUp
        : Wallet;

  const kpiCards: MobileKpiCard[] = [
    {
      id: 'total-open',
      title: 'Total aberto',
      value: formatCurrency(totalOpen),
      helper:
        openInvoicesCount > 0
          ? `${openInvoicesCount} fatura${openInvoicesCount === 1 ? '' : 's'} em aberto`
          : 'Nenhuma fatura em aberto',
      tone: 'default',
      icon: DollarSign,
    },
    {
      id: 'used-limit',
      title: 'Limite utilizado',
      value: `${usedLimitPercentage}%`,
      helper: `${formatCurrency(committedLimitTotal)} de ${formatCurrency(totalLimit)}`,
      valueClassName:
        usedLimitPercentage >= 70 ? limitTone.textClass : undefined,
      tone: limitSummaryTone,
      icon: CreditCard,
    },
    {
      id: 'next-invoice',
      title: 'Próxima fatura',
      value: nextInvoice ? formatCurrency(nextInvoice.openAmount) : '--',
      helper: nextInvoice
        ? `${nextInvoice.cardName} • ${formatDateLabel(nextInvoice.dueDate)}`
        : 'Sem vencimentos abertos',
      tone: nextInvoice ? 'default' : 'success',
      icon: FileText,
    },
    {
      id: 'monthly-expenses',
      title: 'Gasto do mês',
      value: formatCurrency(monthlyExpenses),
      helper: formatMonthlyChangeHelper(
        monthlyExpensesChangePercent,
        previousMonthExpenses,
        monthlyExpenses,
      ),
      helperClassName:
        monthlyExpensesTone === 'danger'
          ? 'text-danger-text font-medium'
          : monthlyExpensesTone === 'success'
            ? 'text-success-text font-medium'
            : undefined,
      tone: monthlyExpensesTone,
      icon: monthlyExpensesIcon,
    },
  ];

  return (
    <div className="w-full space-y-5 sm:mx-auto sm:max-w-md">
      <DashboardHeader name={userName} email={userEmail} photoUrl={photoUrl} />

      <section aria-label="Indicadores do mês" className="relative">
        {invoicesLoading ? (
          <div className="flex gap-2.5 overflow-hidden pb-1">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="w-[11.75rem] shrink-0 rounded-2xl border border-app-border bg-app-surface/75 p-3.5 shadow-sm"
              >
                <div className="h-7 w-7 animate-pulse rounded-full bg-app-elevated" />
                <div className="mt-3 h-3 w-20 animate-pulse rounded-full bg-app-elevated" />
                <div className="mt-2 h-5 w-28 animate-pulse rounded-full bg-app-elevated" />
                <div className="mt-2 h-2.5 w-32 animate-pulse rounded-full bg-app-elevated" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 pr-6 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {kpiCards.map((card) => {
                const Icon = card.icon;

                return (
                  <article
                    key={card.id}
                    className="w-[11.75rem] shrink-0 snap-start rounded-2xl border border-app-border bg-app-surface/80 p-3.5 shadow-md shadow-black/10"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium text-app-muted">
                        {card.title}
                      </span>
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-surface text-neutral-text',
                          card.tone === 'danger' &&
                            'bg-danger-surface text-danger-text',
                          card.tone === 'warning' &&
                            'bg-warning-surface text-warning-text',
                          card.tone === 'success' &&
                            'bg-success-surface text-success-text',
                        )}
                      >
                        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                      </span>
                    </div>

                    <strong
                      className={cn(
                        'currency-value mt-2.5 block text-[1.08rem] font-bold leading-snug text-app-text',
                        card.valueClassName,
                      )}
                    >
                      {card.value}
                    </strong>

                    <p
                      className={cn(
                        'mt-1 truncate text-[0.68rem] leading-4 text-app-muted',
                        card.helperClassName,
                      )}
                    >
                      {card.helper}
                    </p>
                  </article>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-app-bg to-transparent"
            />
          </>
        )}
      </section>

      <InvoiceCarousel
        invoices={invoices}
        loading={invoicesLoading}
        error={invoiceError}
        onRetry={onRetryInvoices}
        onAddCard={onAddCard}
      />

      <MobileTopCategoriesCard
        currentMonthYear={currentMonthYear}
        data={monthlyCategoryExpenses}
        loading={monthlyCategoryExpensesLoading}
        error={monthlyCategoryExpensesError}
        onRetry={onRetryMonthlyCategoryExpenses}
      />

      <CommitmentForecastCard
        data={commitmentForecast}
        error={commitmentForecastError}
        loading={commitmentForecastLoading}
        onRetry={onRetryCommitmentForecast}
        variant="mobile"
      />

      <RecentTransactions
        transactions={transactions}
        loading={transactionsLoading}
        error={transactionsError}
        onRetry={onRetryTransactions}
      />
    </div>
  );
}

type MobileTopCategoriesCardProps = {
  currentMonthYear: { month: number; year: number };
  data: DashboardMonthlyCategoryExpenses | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
};

function MobileTopCategoriesCard({
  currentMonthYear,
  data,
  loading,
  error,
  onRetry,
}: MobileTopCategoriesCardProps) {
  const { formatCurrency } = usePreferences();
  const categories = data?.categories ?? [];
  const total = data?.total ?? 0;
  const periodLabel = formatMonthYearLabel(
    currentMonthYear.month,
    currentMonthYear.year,
  );

  const visibleCategories = categories.slice(0, 4).map((category, index) => ({
    id: category.id,
    name: category.name,
    amount: category.amount,
    percentage: category.percentage,
    color: category.color || getFallbackCategoryColor(index),
  }));

  const remainingCategories = categories.slice(4);
  if (remainingCategories.length > 0) {
    const remainingAmount = remainingCategories.reduce(
      (sum, category) => sum + category.amount,
      0,
    );
    visibleCategories.push({
      id: 'other-categories',
      name: 'Outras',
      amount: remainingAmount,
      percentage: total > 0 ? (remainingAmount / total) * 100 : 0,
      color: '#64748b',
    });
  }

  return (
    <section
      className="space-y-2.5"
      aria-labelledby="mobile-top-categories-title"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="mobile-top-categories-title"
            className="text-base font-semibold text-app-text"
          >
            Top categorias
          </h2>
          <p className="text-xs text-app-muted">{periodLabel}</p>
        </div>

        <Link
          to="/categories"
          className="text-[0.82rem] font-semibold text-accent-text transition-colors hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          Ver categorias
        </Link>
      </div>

      {loading ? (
        <div
          className="space-y-3 rounded-2xl border border-app-border bg-app-surface p-3.5 shadow-md shadow-black/10"
          aria-label="Carregando gastos por categoria"
        >
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="h-3 w-28 animate-pulse rounded-full bg-app-elevated" />
                <div className="h-3 w-16 animate-pulse rounded-full bg-app-elevated" />
              </div>
              <div className="h-2 w-full animate-pulse rounded-full bg-app-elevated" />
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
          title="Não foi possível carregar as categorias"
          description={error}
          action={
            <Button type="button" size="sm" onClick={onRetry}>
              Tentar novamente
            </Button>
          }
        />
      ) : visibleCategories.length > 0 ? (
        <div className="space-y-3 rounded-2xl border border-app-border bg-app-surface p-3.5 shadow-md shadow-black/10">
          <div className="flex items-baseline justify-between gap-3 border-b border-app-border/70 pb-2.5">
            <span className="text-xs text-app-muted">Total no mês</span>
            <strong className="currency-value text-sm font-bold text-app-text">
              {formatCurrency(total)}
            </strong>
          </div>

          <div className="space-y-3">
            {visibleCategories.map((category) => {
              const barWidth = Math.min(Math.max(category.percentage, 3), 100);

              return (
                <div key={category.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-app-text">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: category.color }}
                      />
                      <span className="truncate">{category.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="currency-compact font-semibold text-app-text">
                        {formatCurrency(category.amount)}
                      </span>
                      <span className="w-8 text-right text-[0.68rem] tabular-nums text-app-muted">
                        {Math.round(category.percentage)}%
                      </span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-app-elevated">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: category.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <EmptyState
          icon={<PieChart aria-hidden="true" className="h-5 w-5" />}
          title="Sem gastos por categoria neste mês"
          description="Suas principais despesas do período aparecerão aqui."
        />
      )}
    </section>
  );
}
