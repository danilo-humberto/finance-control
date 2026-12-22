import { Ban, CheckCircle2, Repeat, RotateCcw } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { type InvoiceFilterOption } from '@/components/invoices/InvoiceFilters';
import {
  ActionSheet,
  type ActionSheetAction,
} from '@/components/modals/ActionSheet';
import { ConfirmDialog } from '@/components/modals/ConfirmDialog';
import { RecurringDeleteDialog } from '@/components/transactions/RecurringDeleteDialog';
import { useCategoriesQuery } from '@/hooks/useCategoriesQuery';
import { useCreditCardsQuery } from '@/hooks/useCreditCardsQuery';
import { useCommitmentForecastQuery } from '@/hooks/useDashboardQuery';
import {
  type InstallmentAction,
  useInstallmentActionMutation,
  useInvoiceQuery,
  usePayInvoiceMutation,
  useReopenInvoiceMutation,
} from '@/hooks/useInvoicesQuery';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useNewPurchaseDialog } from '@/hooks/useNewPurchaseDialog';
import { useDeleteRecurringTransactionMutation } from '@/hooks/useRecurringTransactionsQuery';
import { type Invoice, type InvoiceInstallment } from '@/types/invoice';
import { getApiErrorMessage } from '@/utils/apiError';
import {
  getCurrentInvoiceMonthYear,
  getCurrentMonthYear,
} from '@/utils/invoiceCycle';
import { InvoicesMobileView } from './InvoicesMobileView';
import {
  buildCategoryBreakdown,
  buildInvoiceSummary,
  getMonthKey,
  getMonthOptions,
  parseInvoiceMonthYearParams,
  parseMonthKey,
  type InvoiceFeedbackMessage,
} from './invoicesHelpers';

const InvoicesDesktopView = lazy(() =>
  import('./InvoicesDesktopView').then((module) => ({
    default: module.InvoicesDesktopView,
  })),
);

const emptyInvoiceItems: InvoiceInstallment[] = [];

export function InvoicesPage() {
  const navigate = useNavigate();
  const { openNewPurchaseDialog } = useNewPurchaseDialog();
  const [searchParams] = useSearchParams();
  const isDesktopViewport = useIsDesktop();
  const previousViewportRef = useRef(isDesktopViewport);
  const [showMobileCategoryBreakdown, setShowMobileCategoryBreakdown] =
    useState(true);
  const currentMonthYear = useMemo(() => getCurrentMonthYear(), []);
  const initialInvoiceMonthYear = useMemo(
    () =>
      parseInvoiceMonthYearParams(
        searchParams.get('month'),
        searchParams.get('year'),
      ),
    [searchParams],
  );
  const initialCreditCardId = searchParams.get('creditCardId') ?? '';
  const [month, setMonth] = useState(
    initialInvoiceMonthYear?.month ?? currentMonthYear.month,
  );
  const [year, setYear] = useState(
    initialInvoiceMonthYear?.year ?? currentMonthYear.year,
  );
  const [selectedCardId, setSelectedCardId] = useState(initialCreditCardId);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [monthManuallyChanged, setMonthManuallyChanged] = useState(
    Boolean(initialInvoiceMonthYear),
  );
  const [recurringDeleteDialogOpen, setRecurringDeleteDialogOpen] =
    useState(false);
  const [payInvoiceDialogOpen, setPayInvoiceDialogOpen] = useState(false);
  const [reopenInvoiceDialogOpen, setReopenInvoiceDialogOpen] = useState(false);
  const [selectedInstallment, setSelectedInstallment] =
    useState<InvoiceInstallment | null>(null);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] =
    useState<InvoiceFeedbackMessage>(null);

  const cardsQuery = useCreditCardsQuery();
  const categoriesQuery = useCategoriesQuery();
  const commitmentForecastQuery = useCommitmentForecastQuery(
    {
      month,
      year,
      months: 6,
      creditCardId: selectedCardId || undefined,
    },
    Boolean(selectedCardId),
  );
  const installmentActionMutation = useInstallmentActionMutation();
  const payInvoiceMutation = usePayInvoiceMutation();
  const reopenInvoiceMutation = useReopenInvoiceMutation();
  const deleteRecurringTransactionMutation =
    useDeleteRecurringTransactionMutation();

  const cards = useMemo(() => cardsQuery.data ?? [], [cardsQuery.data]);
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const loadingCards = cardsQuery.isPending;
  const loadingCategories = categoriesQuery.isPending;
  const errorCards = cardsQuery.isError
    ? getApiErrorMessage(cardsQuery.error)
    : null;
  const errorCategories = categoriesQuery.isError
    ? getApiErrorMessage(categoriesQuery.error)
    : null;
  const commitmentForecastError = commitmentForecastQuery.isError
    ? getApiErrorMessage(commitmentForecastQuery.error)
    : null;

  const selectedMonthId = getMonthKey(month, year);
  const monthOptions = useMemo(
    () => getMonthOptions(currentMonthYear.month, currentMonthYear.year),
    [currentMonthYear.month, currentMonthYear.year],
  );
  const selectedCard = useMemo(
    () => cards.find((card) => card.id === selectedCardId),
    [cards, selectedCardId],
  );
  const cardOptions = useMemo<InvoiceFilterOption[]>(
    () =>
      cards.length > 0
        ? cards.map((card) => ({ id: card.id, label: card.name }))
        : [{ id: '', label: 'Sem cartões' }],
    [cards],
  );
  const categoryOptions = useMemo<InvoiceFilterOption[]>(
    () => [
      { id: '', label: 'Todas categorias' },
      ...categories
        .filter((category) => category.type === 'EXPENSE')
        .map((category) => ({ id: category.id, label: category.name })),
    ],
    [categories],
  );

  const invoiceFilters = useMemo(
    () => ({
      month,
      year,
      ...(selectedCardId ? { creditCardId: selectedCardId } : {}),
    }),
    [month, selectedCardId, year],
  );
  const waitingForDefaultCard =
    !loadingCards && cards.length > 0 && !selectedCardId;
  const invoiceQueryEnabled = !loadingCards && !waitingForDefaultCard;
  const invoiceQuery = useInvoiceQuery(invoiceFilters, invoiceQueryEnabled);
  const invoice = invoiceQuery.data ?? null;
  const loadingInvoice = waitingForDefaultCard || invoiceQuery.isPending;
  const errorInvoice = invoiceQuery.isError
    ? getApiErrorMessage(invoiceQuery.error)
    : null;
  const actionLoading = installmentActionMutation.isPending;

  const invoiceItems = invoice?.items ?? emptyInvoiceItems;
  const filteredInvoiceItems = useMemo(
    () =>
      selectedCategoryId
        ? invoiceItems.filter(
            (item) => item.category.id === selectedCategoryId,
          )
        : invoiceItems,
    [invoiceItems, selectedCategoryId],
  );
  const filteredInvoiceTotal = useMemo(
    () => filteredInvoiceItems.reduce((sum, item) => sum + item.amount, 0),
    [filteredInvoiceItems],
  );
  const mobileInvoice = useMemo<Invoice | null>(
    () =>
      invoice
        ? {
            ...invoice,
            total: filteredInvoiceTotal,
            items: filteredInvoiceItems,
            filters: {
              ...invoice.filters,
              categoryId: selectedCategoryId || null,
            },
          }
        : null,
    [filteredInvoiceItems, filteredInvoiceTotal, invoice, selectedCategoryId],
  );
  const mobileInvoiceSummary = useMemo(
    () => buildInvoiceSummary(mobileInvoice, selectedCard, month, year),
    [mobileInvoice, month, selectedCard, year],
  );
  const desktopInvoiceSummary = useMemo(
    () => buildInvoiceSummary(invoice, selectedCard, month, year),
    [invoice, month, selectedCard, year],
  );
  const categoryBreakdown = useMemo(
    () => buildCategoryBreakdown(invoiceItems, invoice?.total ?? 0),
    [invoice?.total, invoiceItems],
  );

  useEffect(() => {
    if (previousViewportRef.current !== isDesktopViewport) {
      previousViewportRef.current = isDesktopViewport;
      setActionSheetOpen(false);
    }
  }, [isDesktopViewport]);

  useEffect(() => {
    const invoiceMonthYear = parseInvoiceMonthYearParams(
      searchParams.get('month'),
      searchParams.get('year'),
    );
    const creditCardId = searchParams.get('creditCardId');

    if (creditCardId) {
      setSelectedCardId(creditCardId);
    }

    if (invoiceMonthYear) {
      setMonth(invoiceMonthYear.month);
      setYear(invoiceMonthYear.year);
      setMonthManuallyChanged(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (loadingCards) {
      return;
    }

    if (cards.length === 0) {
      setSelectedCardId('');
      return;
    }

    setSelectedCardId((currentCardId) =>
      cards.some((card) => card.id === currentCardId)
        ? currentCardId
        : (cards[0]?.id ?? ''),
    );
  }, [cards, loadingCards]);

  useEffect(() => {
    if (!selectedCard || monthManuallyChanged) {
      return;
    }

    const currentInvoiceMonthYear = getCurrentInvoiceMonthYear(
      selectedCard.closingDay,
      selectedCard.dueDay,
    );
    setMonth(currentInvoiceMonthYear.month);
    setYear(currentInvoiceMonthYear.year);
  }, [monthManuallyChanged, selectedCard]);

  useEffect(() => {
    setSelectedCategoryId((currentCategoryId) =>
      !currentCategoryId ||
      categories.some((category) => category.id === currentCategoryId)
        ? currentCategoryId
        : '',
    );
  }, [categories]);

  function handleMonthChange(value: string) {
    const selectedMonthYear = parseMonthKey(value);
    setMonthManuallyChanged(true);
    setMonth(selectedMonthYear.month);
    setYear(selectedMonthYear.year);
  }

  function handleCardChange(cardId: string) {
    setSelectedCardId(cardId);
    setMonthManuallyChanged(false);

    const card = cards.find((currentCard) => currentCard.id === cardId);

    if (card) {
      const currentInvoiceMonthYear = getCurrentInvoiceMonthYear(
        card.closingDay,
        card.dueDay,
      );
      setMonth(currentInvoiceMonthYear.month);
      setYear(currentInvoiceMonthYear.year);
    }
  }

  function handleInstallmentActionClick(item: InvoiceInstallment) {
    setSelectedInstallment(item);
    setActionSheetOpen(true);
  }

  function handleDesktopCancelRecurring(item: InvoiceInstallment) {
    setSelectedInstallment(item);
    setActionSheetOpen(false);
    setRecurringDeleteDialogOpen(true);
  }

  const handleInstallmentAction = useCallback(
    async (action: InstallmentAction, installment: InvoiceInstallment) => {
      setFeedbackMessage(null);

      try {
        await installmentActionMutation.mutateAsync({
          action,
          installmentId: installment.id,
        });

        const messageByAction: Record<InstallmentAction, string> = {
          pay: 'Parcela marcada como paga.',
          reopen: 'Parcela reaberta com sucesso.',
          cancel: 'Parcela cancelada com sucesso.',
        };

        setFeedbackMessage({
          tone: 'success',
          message: messageByAction[action],
        });
      } catch (error) {
        setFeedbackMessage({
          tone: 'error',
          message: getApiErrorMessage(error),
        });
      } finally {
        setSelectedInstallment(null);
      }
    },
    [installmentActionMutation],
  );

  const installmentActions = useMemo<ActionSheetAction[]>(() => {
    if (!selectedInstallment) {
      return [];
    }

    if (actionLoading) {
      return [
        {
          label: 'Processando...',
          description: 'Aguarde a atualização da parcela.',
          icon: RotateCcw,
          onClick: () => undefined,
        },
      ];
    }

    const actions: ActionSheetAction[] = [];
    if (selectedInstallment.status === 'OPEN') {
      actions.push(
        {
          label: 'Marcar como paga',
          description: 'Atualizar o status desta parcela para paga',
          icon: CheckCircle2,
          onClick: () => void handleInstallmentAction('pay', selectedInstallment),
        },
        {
          label: 'Cancelar parcela',
          description: 'Atualizar o status desta parcela para cancelada',
          icon: Ban,
          variant: 'danger',
          onClick: () =>
            void handleInstallmentAction('cancel', selectedInstallment),
        },
      );
    } else {
      actions.push({
        label: 'Reabrir parcela',
        description: 'Voltar o status desta parcela para aberta',
        icon: RotateCcw,
        onClick: () =>
          void handleInstallmentAction('reopen', selectedInstallment),
      });
    }
    if (selectedInstallment.transaction.recurringTransactionId) {
      actions.push({
        label: 'Cancelar assinatura recorrente',
        description: 'Encerrar cobranças automáticas desta assinatura',
        icon: Repeat,
        variant: 'danger',
        onClick: () => {
          setActionSheetOpen(false);
          setRecurringDeleteDialogOpen(true);
        },
      });
    }
    return actions;
  }, [actionLoading, handleInstallmentAction, selectedInstallment]);

  const isInvoiceAllPaid =
    filteredInvoiceItems.length > 0 &&
    filteredInvoiceItems.every((item) => item.status === 'PAID');
  const hasPaidInstallments = filteredInvoiceItems.some(
    (item) => item.status === 'PAID',
  );
  const openInstallmentsCount = filteredInvoiceItems.filter(
    (item) => item.status === 'OPEN',
  ).length;
  const paidInstallmentsCount = filteredInvoiceItems.filter(
    (item) => item.status === 'PAID',
  ).length;
  const isPayInvoiceDisabled =
    filteredInvoiceItems.length === 0 ||
    isInvoiceAllPaid ||
    payInvoiceMutation.isPending;

  async function handleConfirmRecurringDelete(includeCurrentMonth: boolean) {
    if (!selectedInstallment?.transaction.recurringTransactionId) {
      return;
    }
    try {
      setFeedbackMessage(null);
      await deleteRecurringTransactionMutation.mutateAsync({
        id: selectedInstallment.transaction.recurringTransactionId,
        includeCurrentMonth,
      });
      setFeedbackMessage({
        tone: 'success',
        message: includeCurrentMonth
          ? 'Assinatura cancelada e cobrança do mês removida.'
          : 'Assinatura cancelada. Cobranças futuras foram removidas.',
      });
      setSelectedInstallment(null);
    } catch (error) {
      setFeedbackMessage({
        tone: 'error',
        message: getApiErrorMessage(error),
      });
    }
  }

  async function handleConfirmPayInvoice() {
    try {
      const result = await payInvoiceMutation.mutateAsync({
        month,
        year,
        creditCardId: selectedCardId || undefined,
      });
      setFeedbackMessage({
        tone: 'success',
        message: `${result.paidCount} ${result.paidCount === 1 ? 'parcela marcada' : 'parcelas marcadas'} como paga(s).`,
      });
    } catch (error) {
      setFeedbackMessage({
        tone: 'error',
        message: getApiErrorMessage(error),
      });
    }
  }

  async function handleConfirmReopenInvoice() {
    try {
      const result = await reopenInvoiceMutation.mutateAsync({
        month,
        year,
        creditCardId: selectedCardId || undefined,
      });
      setFeedbackMessage({
        tone: 'success',
        message: `${result.reopenedCount} ${result.reopenedCount === 1 ? 'parcela reaberta' : 'parcelas reabertas'} com sucesso.`,
      });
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
        <Suspense fallback={<InvoicesDesktopViewLoadingFallback />}>
          <InvoicesDesktopView
            actionLoading={actionLoading}
            cardOptions={cardOptions}
            categoryBreakdown={categoryBreakdown}
            categoryOptions={categoryOptions}
            feedbackMessage={feedbackMessage}
            filteredTotal={filteredInvoiceTotal}
            invoice={desktopInvoiceSummary}
            items={filteredInvoiceItems}
            loading={loadingInvoice || loadingCards || loadingCategories}
            loadError={errorCards ?? errorCategories ?? errorInvoice}
            monthOptions={monthOptions}
            selectedCardId={selectedCardId}
            selectedCategoryId={selectedCategoryId}
            selectedMonthId={selectedMonthId}
            onCancelRecurring={handleDesktopCancelRecurring}
            onCardChange={handleCardChange}
            onCategoryChange={setSelectedCategoryId}
            onInstallmentAction={(action, item) =>
              void handleInstallmentAction(action, item)
            }
            onMonthChange={handleMonthChange}
            onNewPurchase={openNewPurchaseDialog}
            onRetry={() => {
              void Promise.all([
                cardsQuery.refetch(),
                categoriesQuery.refetch(),
                invoiceQuery.refetch(),
              ]);
            }}
            isPayDisabled={isPayInvoiceDisabled}
            isPaying={payInvoiceMutation.isPending}
            onPayInvoice={() => setPayInvoiceDialogOpen(true)}
            canReopenInvoice={hasPaidInstallments}
            isReopening={reopenInvoiceMutation.isPending}
            onReopenInvoice={() => setReopenInvoiceDialogOpen(true)}
            commitmentForecast={commitmentForecastQuery.data ?? null}
            commitmentForecastLoading={
              commitmentForecastQuery.isPending || waitingForDefaultCard
            }
            commitmentForecastError={commitmentForecastError}
            onRetryCommitmentForecast={() =>
              void commitmentForecastQuery.refetch()
            }
            onSelectForecastMonth={(nextMonth, nextYear) =>
              handleMonthChange(getMonthKey(nextMonth, nextYear))
            }
          />
        </Suspense>
      ) : (
        <InvoicesMobileView
          cardOptions={cardOptions}
          categoryBreakdown={categoryBreakdown}
          categoryOptions={categoryOptions}
          commitmentForecast={commitmentForecastQuery.data ?? null}
          commitmentForecastLoading={
            commitmentForecastQuery.isPending || waitingForDefaultCard
          }
          commitmentForecastError={commitmentForecastError}
          onRetryCommitmentForecast={() =>
            void commitmentForecastQuery.refetch()
          }
          onSelectForecastMonth={(nextMonth, nextYear) =>
            handleMonthChange(getMonthKey(nextMonth, nextYear))
          }
          errorCards={errorCards}
          errorCategories={errorCategories}
          errorInvoice={errorInvoice}
          feedbackMessage={feedbackMessage}
          filteredItems={filteredInvoiceItems}
          filteredTotal={filteredInvoiceTotal}
          hasPaidInstallments={hasPaidInstallments}
          invoiceSummary={mobileInvoiceSummary}
          isInvoiceAllPaid={isInvoiceAllPaid}
          isPayDisabled={isPayInvoiceDisabled}
          isPaying={payInvoiceMutation.isPending}
          isReopening={reopenInvoiceMutation.isPending}
          loadingCardInfo={loadingCards || waitingForDefaultCard}
          loadingInvoice={loadingInvoice}
          loadingList={loadingInvoice || loadingCards || loadingCategories}
          monthOptions={monthOptions}
          selectedCardId={selectedCardId}
          selectedCategoryId={selectedCategoryId}
          selectedMonthId={selectedMonthId}
          showCategoryBreakdown={showMobileCategoryBreakdown}
          onCardChange={handleCardChange}
          onCategoryChange={setSelectedCategoryId}
          onItemActionClick={handleInstallmentActionClick}
          onMonthChange={handleMonthChange}
          onNewPurchase={() => navigate('/transactions/new')}
          onPayInvoice={() => setPayInvoiceDialogOpen(true)}
          onReopenInvoice={() => setReopenInvoiceDialogOpen(true)}
          onRetry={() => void invoiceQuery.refetch()}
          onToggleCategoryBreakdown={() =>
            setShowMobileCategoryBreakdown((current) => !current)
          }
        />
      )}

      <RecurringDeleteDialog
        open={recurringDeleteDialogOpen}
        onOpenChange={setRecurringDeleteDialogOpen}
        transactionDescription={selectedInstallment?.description ?? ''}
        confirming={deleteRecurringTransactionMutation.isPending}
        onConfirm={handleConfirmRecurringDelete}
      />

      <ConfirmDialog
        open={payInvoiceDialogOpen}
        onOpenChange={setPayInvoiceDialogOpen}
        title="Marcar fatura como paga"
        description={`Confirmar o pagamento em lote de ${openInstallmentsCount} ${openInstallmentsCount === 1 ? 'parcela em aberto' : 'parcelas em aberto'} desta fatura?`}
        confirmText="Confirmar pagamento"
        cancelText="Cancelar"
        confirming={payInvoiceMutation.isPending}
        onConfirm={handleConfirmPayInvoice}
      />

      <ConfirmDialog
        open={reopenInvoiceDialogOpen}
        onOpenChange={setReopenInvoiceDialogOpen}
        title="Reabrir fatura"
        description={`Deseja reabrir ${paidInstallmentsCount} ${paidInstallmentsCount === 1 ? 'parcela paga' : 'parcelas pagas'} desta fatura para o status aberto?`}
        confirmText="Reabrir fatura"
        cancelText="Cancelar"
        confirming={reopenInvoiceMutation.isPending}
        onConfirm={handleConfirmReopenInvoice}
      />

      <ActionSheet
        open={actionSheetOpen}
        onOpenChange={setActionSheetOpen}
        title={selectedInstallment?.description ?? 'Parcela'}
        actions={installmentActions}
      />
    </>
  );
}

function InvoicesDesktopViewLoadingFallback() {
  return (
    <div className="space-y-6" aria-label="Carregando visualização desktop">
      <div className="h-20 animate-pulse rounded-2xl bg-app-surface/45" />
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="min-h-[22rem] animate-pulse rounded-2xl bg-app-surface/45 xl:col-span-5" />
        <div className="min-h-[22rem] animate-pulse rounded-2xl bg-app-surface/45 xl:col-span-7" />
      </div>
    </div>
  );
}
