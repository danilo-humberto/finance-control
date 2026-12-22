import { CreditCard, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';

import { AuthMessage } from '@/components/auth/AuthMessage';
import { CommitmentForecastCard } from '@/components/dashboard/CommitmentForecastCard';
import {
  InvoiceFilters,
  type InvoiceFilterOption,
} from '@/components/invoices/InvoiceFilters';
import { InvoiceItemsList } from '@/components/invoices/InvoiceItemsList';
import {
  InvoiceSummaryCard,
  type InvoiceSummaryData,
} from '@/components/invoices/InvoiceSummaryCard';
import { Button } from '@/components/ui/Button';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type DashboardCommitmentForecast } from '@/types/dashboard';
import { type InvoiceInstallment } from '@/types/invoice';
import {
  type InvoiceCategoryBreakdown,
  type InvoiceFeedbackMessage,
} from './invoicesHelpers';

type InvoicesMobileViewProps = {
  cardOptions: InvoiceFilterOption[];
  categoryBreakdown: InvoiceCategoryBreakdown[];
  categoryOptions: InvoiceFilterOption[];
  commitmentForecast: DashboardCommitmentForecast | null;
  commitmentForecastError: string | null;
  commitmentForecastLoading: boolean;
  errorCards: string | null;
  errorCategories: string | null;
  errorInvoice: string | null;
  feedbackMessage: InvoiceFeedbackMessage;
  filteredItems: InvoiceInstallment[];
  filteredTotal: number;
  hasPaidInstallments: boolean;
  invoiceSummary: InvoiceSummaryData;
  isInvoiceAllPaid: boolean;
  isPayDisabled: boolean;
  isPaying: boolean;
  isReopening: boolean;
  loadingCardInfo: boolean;
  loadingInvoice: boolean;
  loadingList: boolean;
  monthOptions: InvoiceFilterOption[];
  selectedCardId: string;
  selectedCategoryId: string;
  selectedMonthId: string;
  showCategoryBreakdown: boolean;
  onCardChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onItemActionClick: (item: InvoiceInstallment) => void;
  onMonthChange: (value: string) => void;
  onNewPurchase: () => void;
  onPayInvoice: () => void;
  onReopenInvoice: () => void;
  onRetry: () => void;
  onRetryCommitmentForecast: () => void;
  onSelectForecastMonth: (month: number, year: number) => void;
  onToggleCategoryBreakdown: () => void;
};

export function InvoicesMobileView({
  cardOptions,
  categoryBreakdown,
  categoryOptions,
  commitmentForecast,
  commitmentForecastError,
  commitmentForecastLoading,
  errorCards,
  errorCategories,
  errorInvoice,
  feedbackMessage,
  filteredItems,
  filteredTotal,
  hasPaidInstallments,
  invoiceSummary,
  isInvoiceAllPaid,
  isPayDisabled,
  isPaying,
  isReopening,
  loadingCardInfo,
  loadingInvoice,
  loadingList,
  monthOptions,
  selectedCardId,
  selectedCategoryId,
  selectedMonthId,
  showCategoryBreakdown,
  onCardChange,
  onCategoryChange,
  onItemActionClick,
  onMonthChange,
  onNewPurchase,
  onPayInvoice,
  onReopenInvoice,
  onRetry,
  onRetryCommitmentForecast,
  onSelectForecastMonth,
  onToggleCategoryBreakdown,
}: InvoicesMobileViewProps) {
  const { formatCurrency } = usePreferences();

  return (
    <div className="mx-auto w-full max-w-md space-y-4 pb-6">
      <header className="space-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.36rem] font-bold leading-tight text-app-text">
            Faturas
          </h1>
          <p className="mt-1 text-[0.8rem] leading-5 text-app-muted">
            Acompanhe seus gastos por fatura
          </p>
        </div>

        <nav
          aria-label="Alternar entre cartões e faturas"
          className="grid grid-cols-2 rounded-xl border border-app-border bg-app-surface/75 p-1"
        >
          <Link
            to="/credit-cards"
            className="flex min-h-[40px] items-center justify-center rounded-lg text-xs font-semibold text-app-muted transition-colors hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Meus cartões
          </Link>
          <span
            aria-current="page"
            className="flex min-h-[40px] items-center justify-center rounded-lg bg-accent-surface text-xs font-semibold text-accent-text shadow-sm"
          >
            Faturas
          </span>
        </nav>
      </header>

      {feedbackMessage ? (
        <AuthMessage tone={feedbackMessage.tone}>
          {feedbackMessage.message}
        </AuthMessage>
      ) : errorCards ? (
        <AuthMessage tone="error">{errorCards}</AuthMessage>
      ) : errorCategories ? (
        <AuthMessage tone="error">{errorCategories}</AuthMessage>
      ) : null}

      <div className="space-y-2.5">
        <InvoiceSummaryCard
          invoice={invoiceSummary}
          loadingCardInfo={loadingCardInfo}
          breakdownExpanded={showCategoryBreakdown}
          onBreakdownClick={
            categoryBreakdown.length > 0 ? onToggleCategoryBreakdown : undefined
          }
        />

        {showCategoryBreakdown &&
        !loadingInvoice &&
        categoryBreakdown.length > 0 ? (
          <section
            aria-label="Gastos por categoria na fatura"
            className="space-y-2.5 rounded-2xl border border-app-border bg-app-surface/80 p-3.5 shadow-md shadow-black/10"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-app-muted">
                Gastos por categoria
              </h2>
              {selectedCategoryId ? (
                <button
                  type="button"
                  onClick={() => onCategoryChange('')}
                  className="text-xs font-semibold text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  Limpar filtro
                </button>
              ) : null}
            </div>

            <div className="space-y-2.5">
              {categoryBreakdown.map((category) => {
                const barWidth = Math.min(Math.max(category.percentage, 3), 100);
                const isSelectable = category.id !== 'other-categories';
                const isSelected = selectedCategoryId === category.id;

                return (
                  <button
                    key={category.id}
                    type="button"
                    disabled={!isSelectable}
                    onClick={() => {
                      if (!isSelectable) {
                        return;
                      }
                      onCategoryChange(
                        selectedCategoryId === category.id ? '' : category.id,
                      );
                    }}
                    className={cn(
                      'block w-full rounded-xl p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                      isSelectable && 'hover:bg-app-elevated/60',
                      isSelected &&
                        'bg-accent-surface/60 ring-1 ring-accent-border',
                      !isSelectable && 'cursor-default',
                    )}
                  >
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
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-app-elevated">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${barWidth}%`,
                          backgroundColor: category.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>

      <InvoiceFilters
        monthOptions={monthOptions}
        cardOptions={cardOptions}
        categoryOptions={categoryOptions}
        selectedMonthId={selectedMonthId}
        selectedCardId={selectedCardId}
        selectedCategoryId={selectedCategoryId}
        onMonthChange={onMonthChange}
        onCardChange={onCardChange}
        onCategoryChange={onCategoryChange}
      />

      <CommitmentForecastCard
        data={commitmentForecast}
        error={commitmentForecastError}
        loading={commitmentForecastLoading}
        onRetry={onRetryCommitmentForecast}
        onSelectMonth={onSelectForecastMonth}
        subtitle={`Próximos 6 meses em ${invoiceSummary.cardName}`}
        variant="mobile"
      />

      <InvoiceItemsList
        items={filteredItems}
        total={filteredTotal}
        loading={loadingList}
        error={errorInvoice}
        onRetry={onRetry}
        onNewPurchase={onNewPurchase}
        onItemActionClick={onItemActionClick}
      />

      <div className="space-y-2 pb-4 pt-1">
        <Button
          type="button"
          size="lg"
          disabled={isPayDisabled}
          loading={isPaying}
          onClick={onPayInvoice}
          leftIcon={<CreditCard aria-hidden="true" className="h-4 w-4" />}
          className="h-12 w-full rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 text-[0.86rem] text-white shadow-lg shadow-brand-950/30 hover:from-brand-500 hover:to-brand-400"
        >
          {isInvoiceAllPaid ? 'Fatura já paga' : 'Marcar fatura como paga'}
        </Button>

        {hasPaidInstallments ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={isReopening}
            loading={isReopening}
            onClick={onReopenInvoice}
            leftIcon={<RotateCcw aria-hidden="true" className="h-4 w-4" />}
            className="h-12 w-full rounded-xl text-[0.86rem]"
          >
            Reabrir fatura
          </Button>
        ) : null}
      </div>
    </div>
  );
}
