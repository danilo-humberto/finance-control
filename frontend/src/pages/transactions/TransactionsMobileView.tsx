import { LoaderCircle, Search } from 'lucide-react';

import { AuthMessage } from '@/components/auth/AuthMessage';
import { TransactionGroup } from '@/components/transactions/TransactionGroup';
import { type TransactionListItemData } from '@/components/transactions/TransactionListItem';
import {
  TransactionsFilters,
  type TransactionFilter,
} from '@/components/transactions/TransactionsFilters';
import {
  TransactionsSummary,
  type TransactionsSummaryData,
} from '@/components/transactions/TransactionsSummary';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  type TransactionFeedbackMessage,
  type TransactionGroupData,
} from './transactionsViewHelpers';

type TransactionsMobileViewProps = {
  activeFilter: TransactionFilter;
  feedbackMessage: TransactionFeedbackMessage;
  groups: TransactionGroupData[];
  hasMoreTransactions: boolean;
  loadError: string | null;
  loading: boolean;
  loadingMore: boolean;
  searchTerm: string;
  summary: TransactionsSummaryData;
  onAdvancedFiltersClick: () => void;
  onCreateClick: () => void;
  onFilterChange: (filter: TransactionFilter) => void;
  onLoadMore: () => void;
  onMenuClick: (item: TransactionListItemData) => void;
  onRetry: () => void;
  onSearchChange: (value: string) => void;
};

export function TransactionsMobileView({
  activeFilter,
  feedbackMessage,
  groups,
  hasMoreTransactions,
  loadError,
  loading,
  loadingMore,
  searchTerm,
  summary,
  onAdvancedFiltersClick,
  onCreateClick,
  onFilterChange,
  onLoadMore,
  onMenuClick,
  onRetry,
  onSearchChange,
}: TransactionsMobileViewProps) {
  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <header className="space-y-1">
        <h1 className="text-[1.36rem] font-bold leading-tight text-app-text">
          Movimentações
        </h1>
        <p className="text-[0.8rem] leading-5 text-app-muted">
          Todas as suas entradas e saídas
        </p>
      </header>

      {feedbackMessage ? (
        <AuthMessage tone={feedbackMessage.tone}>
          {feedbackMessage.message}
        </AuthMessage>
      ) : null}

      <TransactionsSummary summary={summary} loading={loading} />

      <TransactionsFilters
        searchTerm={searchTerm}
        activeFilter={activeFilter}
        onSearchChange={onSearchChange}
        onFilterChange={onFilterChange}
        onAdvancedFiltersClick={onAdvancedFiltersClick}
      />

      {loading ? (
        <TransactionsLoadingState />
      ) : loadError ? (
        <EmptyState
          title="Não foi possível carregar as movimentações"
          description={loadError}
          icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
          action={
            <Button type="button" size="sm" onClick={onRetry}>
              Tentar novamente
            </Button>
          }
        />
      ) : groups.length > 0 ? (
        <div className="space-y-4">
          {groups.map((group) => (
            <TransactionGroup
              key={group.key}
              label={group.label}
              transactions={group.transactions}
              onMenuClick={onMenuClick}
            />
          ))}

          {hasMoreTransactions ? (
            <Button
              type="button"
              variant="secondary"
              className="h-10 w-full rounded-2xl border-accent-border bg-accent-surface/60 text-[0.8rem] font-semibold text-accent-text hover:bg-accent-surface"
              disabled={loadingMore}
              onClick={onLoadMore}
            >
              {loadingMore ? 'Carregando...' : 'Carregar mais'}
            </Button>
          ) : null}
        </div>
      ) : (
        <EmptyState
          title="Nenhuma movimentação encontrada"
          description="Registre sua primeira compra para começar."
          icon={<Search aria-hidden="true" className="h-5 w-5" />}
          action={
            <Button type="button" size="sm" onClick={onCreateClick}>
              Novo lançamento
            </Button>
          }
        />
      )}
    </div>
  );
}

function TransactionsLoadingState() {
  return (
    <div className="space-y-4" aria-label="Carregando movimentações">
      {[0, 1].map((group) => (
        <section key={group} className="space-y-2">
          <div className="h-4 w-32 animate-pulse rounded-full bg-app-elevated" />
          <div className="overflow-hidden rounded-2xl border border-app-border bg-app-surface/75 shadow-lg shadow-black/15">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="grid min-h-[4.35rem] grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-app-border/80 px-2.5 py-2.5 last:border-b-0"
              >
                <div className="h-10 w-10 animate-pulse rounded-full bg-app-elevated" />
                <div className="min-w-0 space-y-2">
                  <div className="h-3 w-32 animate-pulse rounded-full bg-app-elevated" />
                  <div className="h-2.5 w-40 animate-pulse rounded-full bg-app-elevated" />
                </div>
                <div className="ml-auto h-3 w-16 animate-pulse rounded-full bg-app-elevated" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
