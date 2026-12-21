import { CalendarDays, LoaderCircle, MoreVertical, Repeat, Search } from 'lucide-react';

import { TransactionCategoryIcon } from '@/components/transactions/TransactionListItem';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type RecurringTransaction } from '@/types/recurring-transaction';

export type RecurringStatusFilter = 'all' | 'active' | 'inactive';

export type RecurringSummaryData = {
  totalMonthly: number;
  activeCount: number;
  inactiveCount: number;
};

type RecurringMobileViewProps = {
  items: RecurringTransaction[];
  loading: boolean;
  loadError: string | null;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  statusFilter: RecurringStatusFilter;
  onStatusFilterChange: (filter: RecurringStatusFilter) => void;
  summary: RecurringSummaryData;
  onRetry: () => void;
  onNewRecurring: () => void;
  onActionMenuClick: (item: RecurringTransaction) => void;
};

const filterTabs: { label: string; value: RecurringStatusFilter }[] = [
  { label: 'Todas', value: 'all' },
  { label: 'Ativas', value: 'active' },
  { label: 'Canceladas', value: 'inactive' },
];

const paymentMethodLabels: Record<string, string> = {
  CREDIT_CARD: 'Cartão',
  DEBIT: 'Débito',
  PIX: 'PIX',
  CASH: 'Dinheiro',
  OTHER: 'Outro',
};

export function RecurringMobileView({
  items,
  loading,
  loadError,
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  summary,
  onRetry,
  onNewRecurring,
  onActionMenuClick,
}: RecurringMobileViewProps) {
  const { formatCurrency } = usePreferences();

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <header className="space-y-1">
        <h1 className="text-[1.36rem] font-bold leading-tight text-app-text">
          Recorrências
        </h1>
        <p className="text-[0.8rem] leading-5 text-app-muted">
          Assinaturas e despesas fixas
        </p>
      </header>

      {/* Summary Cards */}
      <section aria-label="Resumo de recorrências" className="grid grid-cols-2 gap-2.5">
        <article className="rounded-2xl border border-app-border bg-app-surface/75 p-3.5 shadow-lg shadow-black/15">
          <p className="text-[0.7rem] font-medium uppercase tracking-wider text-app-muted">
            Total mensal ativo
          </p>
          {loading ? (
            <div className="mt-2 h-5 w-24 animate-pulse rounded-full bg-app-elevated" />
          ) : (
            <p className="currency-value mt-1 block text-base font-bold text-accent-text">
              {formatCurrency(summary.totalMonthly)}
            </p>
          )}
        </article>
        <article className="rounded-2xl border border-app-border bg-app-surface/75 p-3.5 shadow-lg shadow-black/15">
          <p className="text-[0.7rem] font-medium uppercase tracking-wider text-app-muted">
            Assinaturas ativas
          </p>
          {loading ? (
            <div className="mt-2 h-5 w-10 animate-pulse rounded-full bg-app-elevated" />
          ) : (
            <p className="mt-1 text-base font-bold tabular-nums text-app-text">
              {summary.activeCount}
            </p>
          )}
        </article>
      </section>

      {/* Filter Tabs */}
      <div className="flex rounded-xl border border-app-border bg-app-surface/60 p-1">
        {filterTabs.map((tab) => {
          const isActive = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onStatusFilterChange(tab.value)}
              className={cn(
                'min-h-[40px] flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                isActive
                  ? 'bg-accent-surface text-accent-text shadow-sm'
                  : 'text-app-muted hover:text-app-text',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search Input */}
      <div>
        <Input
          type="search"
          aria-label="Buscar recorrência"
          placeholder="Buscar recorrência..."
          value={searchTerm}
          onChange={(event) => onSearchChange(event.target.value)}
          leftIcon={<Search aria-hidden="true" className="h-4 w-4" />}
          className="h-11 text-xs"
        />
      </div>

      {/* Items List */}
      {loading ? (
        <RecurringMobileLoadingState />
      ) : loadError ? (
        <EmptyState
          title="Não foi possível carregar as recorrências"
          description={loadError}
          icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
          action={
            <Button type="button" size="sm" onClick={onRetry}>
              Tentar novamente
            </Button>
          }
        />
      ) : items.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-app-border bg-app-surface/60 shadow-lg shadow-black/15">
          {items.map((item) => {
            const paymentName =
              item.creditCard?.name ??
              paymentMethodLabels[item.paymentMethod] ??
              item.paymentMethod;
            const categoryLabel = item.subcategory?.name
              ? `${item.category?.name ?? 'Geral'} › ${item.subcategory.name}`
              : item.category?.name ?? 'Geral';

            return (
              <article
                key={item.id}
                className="grid min-h-[4.75rem] grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-app-border/80 px-3 py-3 last:border-b-0 hover:bg-app-elevated/25"
              >
                <TransactionCategoryIcon
                  color={item.category?.color}
                  icon={item.category?.icon}
                />

                <div className="min-w-0 space-y-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h2 className="min-w-0 truncate text-sm font-semibold leading-tight text-app-text">
                      {item.description}
                    </h2>
                    <Badge
                      variant={item.isActive ? 'success' : 'muted'}
                      className="shrink-0 px-1.5 py-0 text-[0.6rem] leading-tight"
                    >
                      {item.isActive ? 'Ativa' : 'Encerrada'}
                    </Badge>
                  </div>

                  <p className="truncate text-[0.7rem] leading-4 text-app-muted">
                    {categoryLabel} • {paymentName}
                  </p>

                  <p className="flex items-center gap-1 text-[0.68rem] font-medium leading-4 text-app-muted">
                    <CalendarDays aria-hidden="true" className="h-3 w-3 shrink-0" />
                    <span className="whitespace-nowrap">Todo dia {item.billingDay}</span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-0.5 text-right">
                  <div>
                    <span className="currency-compact block font-bold text-app-text">
                      {formatCurrency(item.amount)}
                    </span>
                    <span className="block whitespace-nowrap text-[0.62rem] text-app-muted">
                      / mês
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Ações de ${item.description}`}
                    onClick={() => onActionMenuClick(item)}
                    className="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-app-muted transition-colors hover:bg-app-elevated hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    <MoreVertical aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="Nenhuma recorrência encontrada"
          description={
            searchTerm
              ? 'Tente buscar com outro termo ou filtro.'
              : 'Cadastre suas assinaturas e despesas fixas para projetá-las automaticamente.'
          }
          icon={<Repeat aria-hidden="true" className="h-5 w-5" />}
          action={
            <Button type="button" size="sm" onClick={onNewRecurring}>
              Nova recorrência
            </Button>
          }
        />
      )}
    </div>
  );
}

function RecurringMobileLoadingState() {
  return (
    <div className="space-y-2.5" aria-label="Carregando recorrências">
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="flex min-h-[4.5rem] items-center gap-3 rounded-2xl border border-app-border bg-app-surface/60 p-3"
        >
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-app-elevated" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-32 animate-pulse rounded-full bg-app-elevated" />
            <div className="h-2.5 w-24 animate-pulse rounded-full bg-app-elevated" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded-full bg-app-elevated" />
        </div>
      ))}
    </div>
  );
}
