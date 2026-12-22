import {
  CalendarClock,
  CreditCard,
  Edit3,
  LayoutGrid,
  Repeat,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ActionSheet } from '@/components/modals/ActionSheet';
import { ConfirmDialog } from '@/components/modals/ConfirmDialog';
import { RecurringDeleteDialog } from '@/components/transactions/RecurringDeleteDialog';
import { type TransactionListItemData } from '@/components/transactions/TransactionListItem';
import { type TransactionFilter } from '@/components/transactions/TransactionsFilters';
import { type TransactionsSummaryData } from '@/components/transactions/TransactionsSummary';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useNewPurchaseDialog } from '@/hooks/useNewPurchaseDialog';
import { useDeleteRecurringTransactionMutation } from '@/hooks/useRecurringTransactionsQuery';
import {
  transactionsPageSize,
  useDeleteTransactionMutation,
  useTransactionsInfiniteQuery,
} from '@/hooks/useTransactionsQuery';
import { type Transaction } from '@/types/transaction';
import { getApiErrorMessage } from '@/utils/apiError';
import { TransactionsDesktopView } from './TransactionsDesktopView';
import { TransactionsMobileView } from './TransactionsMobileView';
import {
  getFilterParams,
  groupTransactions,
  type TransactionFeedbackMessage,
} from './transactionsViewHelpers';

export function TransactionsPage() {
  const navigate = useNavigate();
  const isDesktopViewport = useIsDesktop();
  const { openNewPurchaseDialog, openEditPurchaseDialog } =
    useNewPurchaseDialog();
  const [selectedTransaction, setSelectedTransaction] =
    useState<Transaction | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<TransactionFilter>('all');
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [recurringDeleteDialogOpen, setRecurringDeleteDialogOpen] =
    useState(false);
  const [feedbackMessage, setFeedbackMessage] =
    useState<TransactionFeedbackMessage>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const activeFilterParams = useMemo(
    () => getFilterParams(activeFilter, debouncedSearch),
    [activeFilter, debouncedSearch],
  );
  const transactionsQuery = useTransactionsInfiniteQuery(activeFilterParams);
  const deleteTransactionMutation = useDeleteTransactionMutation();
  const deleteRecurringTransactionMutation =
    useDeleteRecurringTransactionMutation();

  const transactions = useMemo(
    () =>
      transactionsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [transactionsQuery.data],
  );
  const paginationMeta = transactionsQuery.data?.pages[
    transactionsQuery.data.pages.length - 1
  ]?.meta ?? {
    total: 0,
    page: 1,
    limit: transactionsPageSize,
    totalPages: 0,
  };
  const loading = transactionsQuery.isPending;
  const loadingMore = transactionsQuery.isFetchingNextPage;
  const deleting =
    deleteTransactionMutation.isPending ||
    deleteRecurringTransactionMutation.isPending;
  const loadError =
    transactions.length === 0 && transactionsQuery.isError
      ? getApiErrorMessage(transactionsQuery.error)
      : null;

  const summary: TransactionsSummaryData = transactionsQuery.data?.pages[0]
    ?.summary ?? {
    income: 0,
    expense: 0,
    balance: 0,
  };

  const transactionGroups = useMemo(
    () => groupTransactions(transactions),
    [transactions],
  );
  const hasMoreTransactions = paginationMeta.page < paginationMeta.totalPages;

  async function handleLoadMoreClick() {
    setFeedbackMessage(null);

    try {
      const result = await transactionsQuery.fetchNextPage();

      if (result.isError) {
        setFeedbackMessage({
          tone: 'error',
          message: getApiErrorMessage(result.error),
        });
      }
    } catch (error) {
      setFeedbackMessage({
        tone: 'error',
        message: getApiErrorMessage(error),
      });
    }
  }

  function handleCreateClick() {
    navigate('/transactions/new');
  }

  function handleMenuClick(transactionItem: TransactionListItemData) {
    const transaction = transactions.find(
      (currentTransaction) => currentTransaction.id === transactionItem.id,
    );

    if (!transaction) {
      return;
    }

    setSelectedTransaction(transaction);
    setActionSheetOpen(true);
  }

  function handleDesktopEditClick(transactionItem: TransactionListItemData) {
    const transaction = transactions.find(
      (currentTransaction) => currentTransaction.id === transactionItem.id,
    );

    if (!transaction) {
      return;
    }

    openEditPurchaseDialog(transaction.id);
  }

  function handleDesktopDeleteClick(transactionItem: TransactionListItemData) {
    const transaction = transactions.find(
      (currentTransaction) => currentTransaction.id === transactionItem.id,
    );

    if (!transaction) {
      return;
    }

    setSelectedTransaction(transaction);
    if (transaction.recurringTransactionId) {
      setRecurringDeleteDialogOpen(true);
    } else {
      setDeleteDialogOpen(true);
    }
  }

  function handleEditClick() {
    if (!selectedTransaction) {
      return;
    }

    navigate(`/transactions/${selectedTransaction.id}/edit`);
  }

  function handleDeleteClick() {
    if (selectedTransaction?.recurringTransactionId) {
      setRecurringDeleteDialogOpen(true);
    } else {
      setDeleteDialogOpen(true);
    }
  }

  async function handleConfirmRecurringDelete(includeCurrentMonth: boolean) {
    if (!selectedTransaction?.recurringTransactionId) {
      return;
    }
    try {
      setFeedbackMessage(null);
      await deleteRecurringTransactionMutation.mutateAsync({
        id: selectedTransaction.recurringTransactionId,
        includeCurrentMonth,
      });
      setFeedbackMessage({
        tone: 'success',
        message: includeCurrentMonth
          ? 'Recorrência cancelada e cobrança do mês removida.'
          : 'Recorrência cancelada. Cobranças futuras foram removidas.',
      });
      setSelectedTransaction(null);
    } catch (error) {
      setFeedbackMessage({ tone: 'error', message: getApiErrorMessage(error) });
    }
  }

  async function handleConfirmDelete() {
    if (!selectedTransaction) {
      return;
    }

    try {
      setFeedbackMessage(null);
      await deleteTransactionMutation.mutateAsync(selectedTransaction.id);
      setFeedbackMessage({
        tone: 'success',
        message: 'Movimentação excluída com sucesso.',
      });
      setSelectedTransaction(null);
    } catch (error) {
      setFeedbackMessage({
        tone: 'error',
        message: getApiErrorMessage(error),
      });
    }
  }

  return (
    <>
      {isDesktopViewport ? (
        <TransactionsDesktopView
          activeFilter={activeFilter}
          feedbackMessage={feedbackMessage}
          groups={transactionGroups}
          hasMoreTransactions={hasMoreTransactions}
          loadError={loadError}
          loading={loading}
          loadingMore={loadingMore}
          searchTerm={searchTerm}
          summary={summary}
          onAdvancedFiltersClick={() => setFiltersSheetOpen(true)}
          onCreateClick={openNewPurchaseDialog}
          onDeleteTransaction={handleDesktopDeleteClick}
          onEditTransaction={handleDesktopEditClick}
          onFilterChange={setActiveFilter}
          onLoadMore={() => void handleLoadMoreClick()}
          onRetry={() => void transactionsQuery.refetch()}
          onSearchChange={setSearchTerm}
        />
      ) : (
        <TransactionsMobileView
          activeFilter={activeFilter}
          feedbackMessage={feedbackMessage}
          groups={transactionGroups}
          hasMoreTransactions={hasMoreTransactions}
          loadError={loadError}
          loading={loading}
          loadingMore={loadingMore}
          searchTerm={searchTerm}
          summary={summary}
          onAdvancedFiltersClick={() => setFiltersSheetOpen(true)}
          onCreateClick={handleCreateClick}
          onFilterChange={setActiveFilter}
          onLoadMore={() => void handleLoadMoreClick()}
          onMenuClick={handleMenuClick}
          onRetry={() => void transactionsQuery.refetch()}
          onSearchChange={setSearchTerm}
        />
      )}

      <ActionSheet
        open={actionSheetOpen}
        onOpenChange={setActionSheetOpen}
        title={
          selectedTransaction ? selectedTransaction.description : 'Movimentação'
        }
        actions={
          selectedTransaction?.recurringTransactionId
            ? [
                {
                  label: 'Gerenciar recorrências',
                  description: 'Configurar ou cancelar cobranças recorrentes',
                  icon: Repeat,
                  onClick: () => {
                    setActionSheetOpen(false);
                    navigate('/recurring');
                  },
                },
              ]
            : [
                {
                  label: 'Editar movimentação',
                  description: 'Alterar dados desta movimentação',
                  icon: Edit3,
                  onClick: handleEditClick,
                },
                {
                  label: 'Excluir movimentação',
                  description: 'Remover esta movimentação',
                  icon: Trash2,
                  variant: 'danger',
                  onClick: handleDeleteClick,
                },
              ]
        }
      />

      <ActionSheet
        open={filtersSheetOpen}
        onOpenChange={setFiltersSheetOpen}
        title="Filtros"
        actions={[
          {
            label: 'Todas as movimentações',
            description: 'Remover filtro rápido',
            icon: LayoutGrid,
            onClick: () => setActiveFilter('all'),
          },
          {
            label: 'Somente cartão',
            description: 'Ver pagamentos por cartão',
            icon: CreditCard,
            onClick: () => setActiveFilter('card'),
          },
          {
            label: 'Somente PIX',
            description: 'Ver pagamentos por PIX',
            icon: Wallet,
            onClick: () => setActiveFilter('pix'),
          },
          {
            label: 'Futuros / Agendados',
            description: 'Ver recorrências e lançamentos futuros',
            icon: CalendarClock,
            onClick: () => setActiveFilter('future'),
          },
        ]}
      />

      <RecurringDeleteDialog
        open={recurringDeleteDialogOpen}
        onOpenChange={setRecurringDeleteDialogOpen}
        transactionDescription={selectedTransaction?.description ?? ''}
        confirming={deleteRecurringTransactionMutation.isPending}
        onConfirm={handleConfirmRecurringDelete}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Excluir movimentação"
        description="Tem certeza que deseja excluir esta movimentação?"
        confirmText="Excluir"
        cancelText="Cancelar"
        variant="danger"
        confirming={deleting}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
