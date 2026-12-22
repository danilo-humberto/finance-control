import {
  CalendarDays,
  CreditCard,
  LoaderCircle,
  Plus,
  RotateCcw,
  Tag,
} from 'lucide-react';

import { AuthMessage } from '@/components/auth/AuthMessage';
import { CommitmentForecastCard } from '@/components/dashboard/CommitmentForecastCard';
import { type InvoiceFilterOption } from '@/components/invoices/InvoiceFilters';
import { type InvoiceSummaryData } from '@/components/invoices/InvoiceSummaryCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { type InstallmentAction } from '@/hooks/useInvoicesQuery';
import { type DashboardCommitmentForecast } from '@/types/dashboard';
import { type InvoiceInstallment } from '@/types/invoice';
import {
  InvoiceItemsTable,
  InvoicesDesktopLoadingState,
} from './InvoicesDesktopItemsTable';
import {
  CategoryBreakdownPanel,
  DesktopFilterCombobox,
  InvoiceUsagePanel,
  type DesktopFilterConfig,
} from './InvoicesDesktopPanels';
import {
  type InvoiceCategoryBreakdown,
  type InvoiceFeedbackMessage,
} from './invoicesHelpers';

type InvoicesDesktopViewProps = {
  actionLoading?: boolean;
  cardOptions: InvoiceFilterOption[];
  categoryBreakdown: InvoiceCategoryBreakdown[];
  categoryOptions: InvoiceFilterOption[];
  feedbackMessage: InvoiceFeedbackMessage;
  filteredTotal: number;
  invoice: InvoiceSummaryData;
  items: InvoiceInstallment[];
  loading: boolean;
  loadError: string | null;
  monthOptions: InvoiceFilterOption[];
  selectedCardId: string;
  selectedCategoryId: string;
  selectedMonthId: string;
  onCancelRecurring: (item: InvoiceInstallment) => void;
  onCardChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onInstallmentAction: (
    action: InstallmentAction,
    item: InvoiceInstallment,
  ) => void;
  onMonthChange: (value: string) => void;
  onNewPurchase: () => void;
  onRetry: () => void;
  isPayDisabled?: boolean;
  isPaying?: boolean;
  onPayInvoice?: () => void;
  canReopenInvoice?: boolean;
  isReopening?: boolean;
  onReopenInvoice?: () => void;
  commitmentForecast: DashboardCommitmentForecast | null;
  commitmentForecastLoading: boolean;
  commitmentForecastError: string | null;
  onRetryCommitmentForecast: () => void;
  onSelectForecastMonth: (month: number, year: number) => void;
};

export function InvoicesDesktopView({
  actionLoading = false,
  cardOptions,
  categoryBreakdown,
  categoryOptions,
  feedbackMessage,
  filteredTotal,
  invoice,
  items,
  loading,
  loadError,
  monthOptions,
  selectedCardId,
  selectedCategoryId,
  selectedMonthId,
  onCancelRecurring,
  onCardChange,
  onCategoryChange,
  onInstallmentAction,
  onMonthChange,
  onNewPurchase,
  onRetry,
  isPayDisabled = false,
  isPaying = false,
  onPayInvoice,
  canReopenInvoice = false,
  isReopening = false,
  onReopenInvoice,
  commitmentForecast,
  commitmentForecastLoading,
  commitmentForecastError,
  onRetryCommitmentForecast,
  onSelectForecastMonth,
}: InvoicesDesktopViewProps) {
  const filters: DesktopFilterConfig[] = [
    {
      label: 'Mês da fatura',
      ariaLabel: 'Filtrar fatura por mês',
      icon: CalendarDays,
      options: monthOptions,
      searchPlaceholder: 'Buscar mês...',
      emptyMessage: 'Nenhum mês encontrado.',
      value: selectedMonthId,
      onChange: onMonthChange,
    },
    {
      label: 'Cartão',
      ariaLabel: 'Filtrar fatura por cartão',
      icon: CreditCard,
      options: cardOptions,
      searchPlaceholder: 'Buscar cartão...',
      emptyMessage: 'Nenhum cartão encontrado.',
      value: selectedCardId,
      onChange: onCardChange,
    },
    {
      label: 'Categoria da tabela',
      ariaLabel: 'Filtrar itens da fatura por categoria',
      icon: Tag,
      options: categoryOptions,
      searchPlaceholder: 'Buscar categoria...',
      emptyMessage: 'Nenhuma categoria encontrada.',
      value: selectedCategoryId,
      onChange: onCategoryChange,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[2rem] font-bold leading-tight text-app-text">
            Faturas
          </h1>
          <p className="mt-2 text-sm leading-6 text-app-muted">
            Acompanhe seus gastos por fatura
          </p>
        </div>

        <div className="flex items-center gap-3">
          {canReopenInvoice && onReopenInvoice ? (
            <Button
              type="button"
              variant="secondary"
              disabled={isReopening}
              loading={isReopening}
              onClick={onReopenInvoice}
              leftIcon={<RotateCcw aria-hidden="true" className="h-4 w-4" />}
              className="h-11 shrink-0 rounded-xl px-4"
            >
              Reabrir fatura
            </Button>
          ) : null}
          {onPayInvoice ? (
            <Button
              type="button"
              variant="secondary"
              disabled={isPayDisabled}
              loading={isPaying}
              onClick={onPayInvoice}
              leftIcon={<CreditCard aria-hidden="true" className="h-4 w-4" />}
              className="h-11 shrink-0 rounded-xl px-4"
            >
              {isPayDisabled &&
              items.length > 0 &&
              items.every((i) => i.status === 'PAID')
                ? 'Fatura já paga'
                : 'Marcar fatura como paga'}
            </Button>
          ) : null}
          <Button
            type="button"
            onClick={onNewPurchase}
            leftIcon={<Plus aria-hidden="true" className="h-5 w-5" />}
            className="h-11 shrink-0 rounded-xl px-5"
          >
            Novo lançamento
          </Button>
        </div>
      </header>

      {feedbackMessage ? (
        <AuthMessage tone={feedbackMessage.tone}>
          {feedbackMessage.message}
        </AuthMessage>
      ) : null}

      <section
        aria-label="Filtros da fatura"
        className="grid grid-cols-3 gap-3 rounded-2xl border border-app-border bg-app-surface/45 p-4 shadow-lg shadow-black/10"
      >
        {filters.map((filter) => (
          <DesktopFilterCombobox key={filter.ariaLabel} config={filter} />
        ))}
      </section>

      {loading ? (
        <InvoicesDesktopLoadingState />
      ) : loadError ? (
        <EmptyState
          icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
          title="Não foi possível carregar a fatura"
          description={loadError}
          action={
            <Button type="button" size="sm" onClick={onRetry}>
              Tentar novamente
            </Button>
          }
        />
      ) : (
        <>
          <section
            aria-label="Visão analítica da fatura"
            className="grid gap-6 xl:grid-cols-12"
          >
            <InvoiceUsagePanel invoice={invoice} />
            <CategoryBreakdownPanel categories={categoryBreakdown} />
          </section>

          <CommitmentForecastCard
            data={commitmentForecast}
            error={commitmentForecastError}
            loading={commitmentForecastLoading}
            onRetry={onRetryCommitmentForecast}
            onSelectMonth={onSelectForecastMonth}
            subtitle={`Projeção dos próximos 6 meses no cartão ${invoice.cardName} (clique em um mês para abrir a fatura)`}
            variant="desktop"
          />

          <InvoiceItemsTable
            actionLoading={actionLoading}
            items={items}
            filteredTotal={filteredTotal}
            categoryFilterActive={Boolean(selectedCategoryId)}
            onCancelRecurring={onCancelRecurring}
            onInstallmentAction={onInstallmentAction}
            onNewPurchase={onNewPurchase}
          />
        </>
      )}
    </div>
  );
}
