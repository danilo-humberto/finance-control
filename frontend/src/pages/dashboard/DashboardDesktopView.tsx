import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DollarSign,
  FileText,
  LoaderCircle,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { CommitmentForecastCard } from '@/components/dashboard/CommitmentForecastCard';
import { MonthlyCategoryExpensesChart } from '@/components/dashboard/MonthlyCategoryExpensesChart';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { formatMonthYearLabel } from '@/utils/monthlyCategoryChart';
import { getLimitUsageTone } from '@/utils/semanticColors';
import {
  type DashboardCurrentInvoice,
  type DashboardRecentTransaction,
} from '@/types/dashboard';

import { type DashboardPageData } from './useDashboardPageData';

type DashboardDesktopViewProps = DashboardPageData;

type SummaryCardProps = {
  description: string;
  descriptionClassName?: string;
  icon: LucideIcon;
  loading?: boolean;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  title: string;
  value: string;
  valueClassName?: string;
};

const maxPercent = 100;
const fallbackPaymentBadgeColors = [
  'bg-red-500',
  'bg-violet-500',
  'bg-sky-500',
  'bg-orange-500',
  'bg-emerald-500',
] as const;

function getFirstName(name?: string | null, email?: string | null) {
  const displayName = name?.trim() || email?.split('@')[0]?.trim() || '';

  return displayName.split(' ')[0] || 'Usuário';
}

function clampPercentage(value: number) {
  return Math.min(Math.max(Math.round(value), 0), maxPercent);
}

function hexToRgba(color: string | null | undefined, alpha: number) {
  if (!color) {
    return undefined;
  }

  const normalizedColor = color.trim().replace('#', '');
  const hex =
    normalizedColor.length === 3
      ? normalizedColor
          .split('')
          .map((part) => `${part}${part}`)
          .join('')
      : normalizedColor;

  if (!/^[0-9a-fA-F]{6}$/.test(hex)) {
    return undefined;
  }

  const red = parseInt(hex.slice(0, 2), 16);
  const green = parseInt(hex.slice(2, 4), 16);
  const blue = parseInt(hex.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function getCategoryPillStyle(color: string | null | undefined) {
  return {
    backgroundColor: hexToRgba(color, 0.16),
    borderColor: hexToRgba(color, 0.28),
    color: color || undefined,
  };
}

function getPaymentInitial(label: string) {
  return label.trim().charAt(0).toUpperCase() || '?';
}

function getPaymentBadgeClass(label: string) {
  const normalizedLabel = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (normalizedLabel.includes('santander')) {
    return 'bg-red-500';
  }

  if (normalizedLabel.includes('nubank')) {
    return 'bg-violet-500';
  }

  if (normalizedLabel.includes('itau')) {
    return 'bg-orange-500';
  }

  const colorIndex =
    Array.from(normalizedLabel).reduce(
      (total, character) => total + character.charCodeAt(0),
      0,
    ) % fallbackPaymentBadgeColors.length;

  return fallbackPaymentBadgeColors[colorIndex];
}

function formatSignedCurrency(
  value: number,
  formatCurrency: (value: number) => string,
) {
  if (value < 0) {
    return `-${formatCurrency(Math.abs(value))}`;
  }

  return `+${formatCurrency(value)}`;
}

const changePercentFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});

function formatMonthlyChangeDescription(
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

export function DashboardDesktopView({
  commitmentForecast,
  commitmentForecastError,
  commitmentForecastLoading,
  currentMonthYear,
  isCurrentMonth,
  kpis,
  invoices,
  invoiceError,
  invoicesLoading,
  monthlyCategoryExpenses,
  monthlyCategoryExpensesError,
  monthlyCategoryExpensesLoading,
  onNewPurchase,
  onNextMonth,
  onPreviousMonth,
  onResetCurrentMonth,
  onRetryCommitmentForecast,
  onRetryInvoices,
  onRetryMonthlyCategoryExpenses,
  onRetryTransactions,
  onSelectForecastMonth,
  selectedMonthYear,
  transactions,
  transactionsError,
  transactionsLoading,
  userEmail,
  userName,
}: DashboardDesktopViewProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();
  const firstName = getFirstName(userName, userEmail);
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
    (totalLimit > 0 ? clampPercentage((committedLimitTotal / totalLimit) * 100) : 0);
  const limitTone = getLimitUsageTone(usedLimitPercentage);
  const limitSummaryTone: SummaryCardProps['tone'] =
    usedLimitPercentage >= 90
      ? 'danger'
      : usedLimitPercentage >= 70
        ? 'warning'
        : 'default';
  const nextInvoice = kpis?.nextInvoice ?? null;
  const monthlyExpenses = kpis?.monthlyExpenses ?? monthlyCategoryExpenses?.total ?? 0;
  const previousMonthExpenses = kpis?.previousMonthExpenses ?? 0;
  const monthlyExpensesChangePercent = kpis?.monthlyExpensesChangePercent ?? null;
  const monthlyExpensesDescription = formatMonthlyChangeDescription(
    monthlyExpensesChangePercent,
    previousMonthExpenses,
    monthlyExpenses,
  );
  const monthlyExpensesTone: SummaryCardProps['tone'] =
    monthlyExpensesChangePercent === null || Math.abs(monthlyExpensesChangePercent) < 0.05
      ? 'default'
      : monthlyExpensesChangePercent > 0
        ? 'danger'
        : 'success';
  const monthlyExpensesIcon =
    monthlyExpensesChangePercent !== null && monthlyExpensesChangePercent < 0
      ? TrendingDown
      : monthlyExpensesChangePercent !== null && monthlyExpensesChangePercent > 0
        ? TrendingUp
        : Wallet;
  const periodLabel = formatMonthYearLabel(
    selectedMonthYear.month,
    selectedMonthYear.year,
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <h1 className="text-[2rem] font-bold leading-tight text-app-text">
            Olá, {firstName} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-2 text-sm leading-6 text-app-muted">
            Aqui está o resumo da sua vida financeira.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex h-11 items-center rounded-xl border border-app-border bg-app-surface/75 p-1 shadow-sm"
            role="group"
            aria-label="Selecionar período do resumo"
          >
            <button
              type="button"
              onClick={onPreviousMonth}
              aria-label="Mês anterior"
              title="Mês anterior"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-elevated hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onResetCurrentMonth}
              disabled={isCurrentMonth}
              title={
                isCurrentMonth
                  ? 'Período atual'
                  : 'Clique para voltar ao mês atual'
              }
              className={cn(
                'inline-flex h-9 min-w-[9.5rem] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                isCurrentMonth
                  ? 'cursor-default text-app-text'
                  : 'text-accent-text hover:bg-app-elevated',
              )}
            >
              <CalendarDays
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-app-muted"
              />
              <span className="whitespace-nowrap">{periodLabel}</span>
            </button>

            <button
              type="button"
              onClick={onNextMonth}
              aria-label="Próximo mês"
              title="Próximo mês"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-elevated hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>

          <Button
            type="button"
            onClick={onNewPurchase}
            leftIcon={<Plus aria-hidden="true" className="h-4 w-4" />}
            className="h-11 rounded-xl px-4"
          >
            Novo lançamento
          </Button>
        </div>
      </header>

      <section
        className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4"
        aria-label="Resumo financeiro"
      >
        <SummaryCard
          title="Total aberto"
          value={formatCurrency(totalOpen)}
          description={
            openInvoicesCount > 0
              ? `${openInvoicesCount} fatura${openInvoicesCount === 1 ? '' : 's'} em aberto`
              : 'Nenhuma fatura em aberto'
          }
          icon={DollarSign}
          loading={invoicesLoading}
        />
        <SummaryCard
          title="Limite utilizado"
          value={`${usedLimitPercentage}%`}
          description={`${formatCurrency(committedLimitTotal)} de ${formatCurrency(totalLimit)}`}
          icon={CreditCard}
          loading={invoicesLoading}
          tone={limitSummaryTone}
          valueClassName={usedLimitPercentage >= 70 ? limitTone.textClass : undefined}
        />
        <SummaryCard
          title="Próxima fatura"
          value={nextInvoice ? formatCurrency(nextInvoice.openAmount) : '--'}
          description={
            nextInvoice
              ? `${nextInvoice.cardName}, vencimento ${formatDateLabel(nextInvoice.dueDate)}`
              : 'Nenhuma fatura em aberto'
          }
          icon={FileText}
          loading={invoicesLoading}
          tone={nextInvoice ? 'default' : 'success'}
        />
        <SummaryCard
          title="Gasto do mês"
          value={formatCurrency(monthlyExpenses)}
          description={monthlyExpensesDescription}
          descriptionClassName={
            monthlyExpensesTone === 'danger'
              ? 'text-danger-text font-medium'
              : monthlyExpensesTone === 'success'
                ? 'text-success-text font-medium'
                : undefined
          }
          icon={monthlyExpensesIcon}
          loading={monthlyCategoryExpensesLoading}
          tone={monthlyExpensesTone}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <MonthlyCategoryExpensesChart
            currentMonthYear={currentMonthYear}
            data={monthlyCategoryExpenses}
            error={monthlyCategoryExpensesError}
            loading={monthlyCategoryExpensesLoading}
            onRetry={onRetryMonthlyCategoryExpenses}
          />
        </div>
        <DashboardInvoicesPanel
          error={invoiceError}
          invoices={invoices}
          loading={invoicesLoading}
          onRetry={onRetryInvoices}
        />
      </div>

      <CommitmentForecastCard
        data={commitmentForecast}
        error={commitmentForecastError}
        loading={commitmentForecastLoading}
        onRetry={onRetryCommitmentForecast}
        onSelectMonth={onSelectForecastMonth}
        variant="desktop"
      />

      <RecentTransactionsDesktopTable
        error={transactionsError}
        loading={transactionsLoading}
        transactions={transactions}
        onRetry={onRetryTransactions}
      />
    </div>
  );
}

function SummaryCard({
  description,
  descriptionClassName,
  icon: Icon,
  loading = false,
  tone = 'default',
  title,
  value,
  valueClassName,
}: SummaryCardProps) {
  return (
    <article className="min-h-[8.5rem] rounded-2xl border border-app-border bg-app-surface/75 p-4 shadow-lg shadow-black/15">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-surface text-neutral-text',
            tone === 'danger' && 'bg-danger-surface text-danger-text',
            tone === 'warning' && 'bg-warning-surface text-warning-text',
            tone === 'success' && 'bg-success-surface text-success-text',
          )}
        >
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-app-text">{title}</p>
          {loading ? (
            <div className="mt-4 h-7 w-32 animate-pulse rounded-full bg-app-elevated" />
          ) : (
            <strong
              className={cn(
                'currency-kpi mt-4 block font-bold text-app-text',
                valueClassName,
              )}
            >
              {value}
            </strong>
          )}
          <p
            className={cn(
              'mt-3 line-clamp-2 text-xs leading-5 text-app-muted',
              descriptionClassName,
            )}
          >
            {description}
          </p>
        </div>
      </div>
    </article>
  );
}

type RecentTransactionsDesktopTableProps = {
  error: string | null;
  loading: boolean;
  onRetry: () => void;
  transactions: DashboardRecentTransaction[];
};

function RecentTransactionsDesktopTable({
  error,
  loading,
  onRetry,
  transactions,
}: RecentTransactionsDesktopTableProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();

  return (
    <section
      className="rounded-2xl border border-app-border bg-app-surface/75 p-4 shadow-lg shadow-black/15"
      aria-labelledby="dashboard-desktop-transactions-title"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="dashboard-desktop-transactions-title"
          className="text-base font-semibold text-app-text"
        >
          Últimas movimentações
        </h2>
        <Link
          to="/transactions"
          className="text-sm font-semibold text-brand-400 transition-colors hover:text-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          Ver todas
        </Link>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-app-border">
        {loading ? (
          <TransactionsTableSkeleton />
        ) : error ? (
          <EmptyState
            icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
            title="Não foi possível carregar as movimentações"
            description={error}
            action={
              <Button type="button" size="sm" onClick={onRetry}>
                Tentar novamente
              </Button>
            }
          />
        ) : transactions.length > 0 ? (
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-app-elevated/45 text-xs uppercase text-app-muted">
              <tr>
                <th className="w-[28%] px-4 py-3 font-semibold 2xl:w-[34%]">
                  Descrição
                </th>
                <th className="w-[20%] px-4 py-3 font-semibold">Categoria</th>
                <th className="w-[22%] px-4 py-3 font-semibold">
                  Cartão / Conta
                </th>
                <th className="w-[12%] px-4 py-3 font-semibold">Data</th>
                <th className="w-[18%] px-4 py-3 text-right font-semibold 2xl:w-[12%]">
                  Valor
                </th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((transaction) => {
                const isIncome = transaction.transactionType === 'INCOME';

                return (
                  <tr
                    key={transaction.id}
                    className="border-t border-app-border transition-colors hover:bg-app-elevated/40"
                  >
                    <td className="min-w-0 px-4 py-3">
                      <Link
                        to="/transactions"
                        className="block truncate font-semibold text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        {transaction.description}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-flex max-w-full items-center rounded-full border border-app-border bg-app-icon px-2.5 py-1 text-xs font-semibold text-brand-400"
                        style={getCategoryPillStyle(transaction.categoryColor)}
                      >
                        <span className="truncate">
                          {transaction.categoryName}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {transaction.paymentMethod === 'CREDIT_CARD' ? (
                        <span className="inline-flex max-w-full items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[0.66rem] font-bold leading-none text-white shadow-sm shadow-black/25',
                              getPaymentBadgeClass(transaction.paymentLabel),
                            )}
                          >
                            {getPaymentInitial(transaction.paymentLabel)}
                          </span>
                          <span className="truncate text-app-text">
                            {transaction.paymentLabel}
                          </span>
                        </span>
                      ) : (
                        <span className="block truncate text-app-muted">
                          {transaction.paymentLabel}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-app-muted">
                      {formatDateLabel(transaction.dateLabel)}
                    </td>
                    <td
                      className={cn(
                        'currency-value px-4 py-3 text-right font-semibold',
                        isIncome ? 'text-success-text' : 'text-danger-text',
                      )}
                    >
                      {formatSignedCurrency(transaction.amount, formatCurrency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <EmptyState
            icon={<Receipt aria-hidden="true" className="h-5 w-5" />}
            title="Nenhuma movimentação ainda"
            description="Registre seu primeiro lançamento para começar."
          />
        )}
      </div>
    </section>
  );
}

function TransactionsTableSkeleton() {
  return (
    <div aria-label="Carregando últimas movimentações">
      {[0, 1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className="grid grid-cols-[2fr_1fr_1fr_0.75fr_0.75fr] gap-4 border-t border-app-border px-4 py-4 first:border-t-0"
        >
          {[0, 1, 2, 3, 4].map((column) => (
            <div
              key={column}
              className="h-3 animate-pulse rounded-full bg-app-elevated"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

type DashboardInvoicesPanelProps = {
  error: string | null;
  invoices: DashboardCurrentInvoice[];
  loading: boolean;
  onRetry: () => void;
};

function DashboardInvoicesPanel({
  error,
  invoices,
  loading,
  onRetry,
}: DashboardInvoicesPanelProps) {
  return (
    <aside
      className="self-start rounded-2xl border border-app-border bg-app-surface/75 p-4 shadow-lg shadow-black/15"
      aria-labelledby="dashboard-desktop-invoices-title"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="dashboard-desktop-invoices-title"
          className="text-base font-semibold text-app-text"
        >
          Seus cartões e faturas
        </h2>
        <Link
          to="/invoices"
          className="text-sm font-semibold text-brand-400 transition-colors hover:text-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          Ver todas
        </Link>
      </div>

      <div className="mt-4 space-y-3">
        {loading ? (
          <InvoicesPanelSkeleton />
        ) : error ? (
          <EmptyState
            icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
            title="Não foi possível carregar as faturas"
            description={error}
            action={
              <Button type="button" size="sm" onClick={onRetry}>
                Tentar novamente
              </Button>
            }
          />
        ) : invoices.length > 0 ? (
          invoices.map((invoice) => (
            <InvoicePanelItem key={invoice.id} invoice={invoice} />
          ))
        ) : (
          <EmptyState
            icon={<CreditCard aria-hidden="true" className="h-5 w-5" />}
            title="Nenhum cartão cadastrado"
            description="Cadastre um cartão para acompanhar suas faturas."
          />
        )}
      </div>
    </aside>
  );
}

function InvoicesPanelSkeleton() {
  return (
    <>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="rounded-xl border border-app-border bg-app-bg/35 p-4"
        >
          <div className="h-4 w-32 animate-pulse rounded-full bg-app-elevated" />
          <div className="mt-4 h-6 w-28 animate-pulse rounded-full bg-app-elevated" />
          <div className="mt-4 h-2 w-full animate-pulse rounded-full bg-app-elevated" />
        </div>
      ))}
    </>
  );
}

type InvoicePanelItemProps = {
  invoice: DashboardCurrentInvoice;
};

function InvoicePanelItem({ invoice }: InvoicePanelItemProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();
  const isPaid = invoice.status === 'PAID';
  const progress = clampPercentage(invoice.usedPercentage);
  const limitTone = getLimitUsageTone(invoice.usedPercentage);
  const invoiceUrl = `/invoices?creditCardId=${encodeURIComponent(
    invoice.creditCardId,
  )}&month=${invoice.month}&year=${invoice.year}`;

  return (
    <Link
      to={invoiceUrl}
      className="block rounded-xl border border-app-border bg-app-bg/35 p-4 transition-colors hover:bg-app-elevated/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-lg shadow-black/20"
          style={{ backgroundColor: invoice.cardColor }}
        >
          {invoice.cardLogo}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-app-text">
              {invoice.cardName}
            </h3>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[0.68rem] font-semibold',
                isPaid
                  ? 'bg-success-surface text-success-text'
                  : 'bg-app-elevated text-app-muted',
              )}
            >
              {isPaid ? 'Paga' : 'Aberta'}
            </span>
          </div>
          <p className="mt-1 text-xs text-app-muted">
            Vencimento {formatDateLabel(invoice.dueDate)}
          </p>
        </div>
      </div>

      <strong className="currency-kpi mt-4 block font-bold text-app-text">
        {formatCurrency(invoice.openAmount)}
      </strong>
      {isPaid && invoice.paidAmount > 0 ? (
        <p className="currency-value mt-1.5 text-xs text-success-text">
          Fatura paga ({formatCurrency(invoice.paidAmount)})
        </p>
      ) : null}
      <div className="mt-4 flex items-center justify-between gap-3 text-xs">
        <span className={cn('font-semibold tabular-nums', limitTone.textClass)}>
          {progress}% utilizado
        </span>
        <span className="currency-value text-app-muted">
          Limite: {formatCurrency(invoice.limit)}
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-app-elevated"
        role="progressbar"
        aria-label={`Uso do limite do cartão ${invoice.cardName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div
          className={cn('h-full rounded-full transition-all', limitTone.barClass)}
          style={{ width: `${progress}%` }}
        />
      </div>
    </Link>
  );
}
