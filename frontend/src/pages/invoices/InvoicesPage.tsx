import {
  Ban,
  CheckCircle2,
  CreditCard,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { AuthMessage } from '@/components/auth/AuthMessage';
import {
  InvoiceFilters,
  type InvoiceFilterOption,
} from '@/components/invoices/InvoiceFilters';
import { InvoiceItemsList } from '@/components/invoices/InvoiceItemsList';
import {
  InvoiceSummaryCard,
  type InvoiceSummaryData,
} from '@/components/invoices/InvoiceSummaryCard';
import {
  ActionSheet,
  type ActionSheetAction,
} from '@/components/modals/ActionSheet';
import { ConfirmDialog } from '@/components/modals/ConfirmDialog';
import { RecurringDeleteDialog } from '@/components/transactions/RecurringDeleteDialog';
import { Button } from '@/components/ui/Button';
import { useCategoriesQuery } from '@/hooks/useCategoriesQuery';
import { useCreditCardsQuery } from '@/hooks/useCreditCardsQuery';
import {
  type InstallmentAction,
  useInstallmentActionMutation,
  useInvoiceQuery,
  usePayInvoiceMutation,
  useReopenInvoiceMutation,
} from '@/hooks/useInvoicesQuery';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { useNewPurchaseDialog } from '@/hooks/useNewPurchaseDialog';
import { usePreferences } from '@/hooks/usePreferences';
import { useDeleteRecurringTransactionMutation } from '@/hooks/useRecurringTransactionsQuery';
import { cn } from '@/lib/utils';
import { type CreditCard as CreditCardType } from '@/types/credit-card';
import { type Invoice, type InvoiceInstallment } from '@/types/invoice';
import { getApiErrorMessage } from '@/utils/apiError';
import { getCardLogo } from '@/utils/cardBrand';
import {
  addMonthsToMonthYear,
  getCurrentInvoiceMonthYear,
  getCurrentMonthYear,
  getInvoiceClosingDateLabel,
  getInvoiceDueDateLabel,
} from '@/utils/invoiceCycle';
import { getFallbackCategoryColor } from '@/utils/monthlyCategoryChart';

const InvoicesDesktopView = lazy(() =>
  import('./InvoicesDesktopView').then((module) => ({
    default: module.InvoicesDesktopView,
  })),
);

type FeedbackMessage = {
  tone: 'error' | 'success' | 'info';
  message: string;
} | null;

type InvoiceCategoryBreakdown = {
  id: string;
  name: string;
  amount: number;
  percentage: number;
  color: string;
};

const defaultColor = '#22c55e';
const emptyInvoiceItems: InvoiceInstallment[] = [];
const monthLabels = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function getMonthKey(month: number, year: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function getMonthOptions(month: number, year: number): InvoiceFilterOption[] {
  return Array.from({ length: 25 }, (_item, index) => {
    const optionDate = addMonthsToMonthYear({ month, year }, index - 12);

    return {
      id: getMonthKey(optionDate.month, optionDate.year),
      label: `${monthLabels[optionDate.month - 1]}/${optionDate.year}`,
    };
  });
}

function parseMonthKey(value: string) {
  const [year, month] = value.split('-').map(Number);

  if (!Number.isInteger(month) || !Number.isInteger(year)) {
    return getCurrentMonthYear();
  }

  return { month, year };
}

function parseInvoiceMonthYearParams(
  monthParam: string | null,
  yearParam: string | null,
) {
  const month = Number(monthParam);
  const year = Number(yearParam);

  if (
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(year)
  ) {
    return null;
  }

  return { month, year };
}

function buildInvoiceSummary(
  invoice: Invoice | null,
  selectedCard: CreditCardType | undefined,
  month: number,
  year: number,
): InvoiceSummaryData {
  const items = invoice?.items ?? [];
  const openAmount = items
    .filter((item) => item.status === 'OPEN')
    .reduce((sum, item) => sum + item.amount, 0);
  const paidAmount = items
    .filter((item) => item.status === 'PAID')
    .reduce((sum, item) => sum + item.amount, 0);
  const total = invoice?.total ?? openAmount + paidAmount;
  const limit = Number(selectedCard?.limitAmount) || 0;
  const committedLimit = selectedCard?.usedLimit ?? openAmount;
  const availableLimit =
    selectedCard?.availableLimit !== undefined
      ? Number(selectedCard.availableLimit)
      : Math.max(limit - committedLimit, 0);
  const usedPercentage =
    limit > 0 ? Math.round((committedLimit / limit) * 100) : 0;
  const isInvoiceAllPaid =
    items.length > 0 && items.every((item) => item.status === 'PAID');

  return {
    cardName: selectedCard?.name ?? 'Fatura',
    cardLogo: selectedCard ? getCardLogo(selectedCard.name) || 'CC' : 'FC',
    cardColor: selectedCard?.color || defaultColor,
    status: isInvoiceAllPaid ? 'PAID' : 'OPEN',
    dueDate: getInvoiceDueDateLabel(selectedCard?.dueDay, month, year),
    closingDate: getInvoiceClosingDateLabel(
      selectedCard?.closingDay,
      selectedCard?.dueDay,
      month,
      year,
    ),
    total,
    limit,
    usedLimit: committedLimit,
    availableLimit,
    openAmount,
    paidAmount,
    usedPercentage,
  };
}

function buildCategoryBreakdown(
  items: InvoiceInstallment[],
  total: number,
): InvoiceCategoryBreakdown[] {
  const groupedCategories = new Map<
    string,
    { id: string; name: string; amount: number; color: string | null }
  >();

  items.forEach((item) => {
    const currentCategory = groupedCategories.get(item.category.id);

    groupedCategories.set(item.category.id, {
      id: item.category.id,
      name: item.category.name,
      amount: (currentCategory?.amount ?? 0) + item.amount,
      color: currentCategory?.color ?? item.category.color ?? null,
    });
  });

  const sortedCategories = Array.from(groupedCategories.values()).sort(
    (left, right) => right.amount - left.amount,
  );
  const visibleCategories = sortedCategories.slice(0, 5);
  const remainingCategories = sortedCategories.slice(5);

  const resolvedCategories = visibleCategories.map((category, index) => ({
    id: category.id,
    name: category.name,
    amount: category.amount,
    color: category.color || getFallbackCategoryColor(index),
  }));

  if (remainingCategories.length > 0) {
    resolvedCategories.push({
      id: 'other-categories',
      name: 'Outras',
      amount: remainingCategories.reduce(
        (sum, category) => sum + category.amount,
        0,
      ),
      color: '#64748b',
    });
  }

  return resolvedCategories.map((category) => ({
    ...category,
    percentage: total > 0 ? (category.amount / total) * 100 : 0,
  }));
}

export function InvoicesPage() {
  const navigate = useNavigate();
  const { formatCurrency } = usePreferences();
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
  const deleteRecurringTransactionMutation =
    useDeleteRecurringTransactionMutation();
  const [selectedInstallment, setSelectedInstallment] =
    useState<InvoiceInstallment | null>(null);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] =
    useState<FeedbackMessage>(null);

  const cardsQuery = useCreditCardsQuery();
  const categoriesQuery = useCategoriesQuery();
  const installmentActionMutation = useInstallmentActionMutation();
  const payInvoiceMutation = usePayInvoiceMutation();

  const cards = cardsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const loadingCards = cardsQuery.isPending;
  const loadingCategories = categoriesQuery.isPending;
  const errorCards = cardsQuery.isError
    ? getApiErrorMessage(cardsQuery.error)
    : null;
  const errorCategories = categoriesQuery.isError
    ? getApiErrorMessage(categoriesQuery.error)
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
        ? cards.map((card) => ({
            id: card.id,
            label: card.name,
          }))
        : [{ id: '', label: 'Sem cartões' }],
    [cards],
  );

  const categoryOptions = useMemo<InvoiceFilterOption[]>(
    () => [
      { id: '', label: 'Todas categorias' },
      ...categories
        .filter((category) => category.type === 'EXPENSE')
        .map((category) => ({
          id: category.id,
          label: category.name,
        })),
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

    setSelectedCardId((currentCardId) => {
      if (cards.some((card) => card.id === currentCardId)) {
        return currentCardId;
      }

      return cards[0]?.id ?? '';
    });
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
    setSelectedCategoryId((currentCategoryId) => {
      if (
        !currentCategoryId ||
        categories.some((category) => category.id === currentCategoryId)
      ) {
        return currentCategoryId;
      }

      return '';
    });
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

  async function handleInstallmentAction(
    action: InstallmentAction,
    installment: InvoiceInstallment,
  ) {
    setFeedbackMessage(null);

    try {
      await installmentActionMutation.mutateAsync({
        action,
        installmentId: installment.id,
      });

      if (action === 'pay') {
        setFeedbackMessage({
          tone: 'success',
          message: 'Parcela marcada como paga.',
        });
      } else if (action === 'reopen') {
        setFeedbackMessage({
          tone: 'success',
          message: 'Parcela reaberta com sucesso.',
        });
      } else {
        setFeedbackMessage({
          tone: 'success',
          message: 'Parcela cancelada com sucesso.',
        });
      }
    } catch (error) {
      setFeedbackMessage({
        tone: 'error',
        message: getApiErrorMessage(error),
      });
    } finally {
      setSelectedInstallment(null);
    }
  }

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
  }, [actionLoading, selectedInstallment]);

  const [payInvoiceDialogOpen, setPayInvoiceDialogOpen] = useState(false);
  const [reopenInvoiceDialogOpen, setReopenInvoiceDialogOpen] = useState(false);
  const reopenInvoiceMutation = useReopenInvoiceMutation();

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
          />
        </Suspense>
      ) : (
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
              invoice={mobileInvoiceSummary}
              loadingCardInfo={loadingCards || waitingForDefaultCard}
              breakdownExpanded={showMobileCategoryBreakdown}
              onBreakdownClick={
                categoryBreakdown.length > 0
                  ? () =>
                      setShowMobileCategoryBreakdown((current) => !current)
                  : undefined
              }
            />

            {showMobileCategoryBreakdown &&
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
                      onClick={() => setSelectedCategoryId('')}
                      className="text-xs font-semibold text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      Limpar filtro
                    </button>
                  ) : null}
                </div>

                <div className="space-y-2.5">
                  {categoryBreakdown.map((category) => {
                    const barWidth = Math.min(
                      Math.max(category.percentage, 3),
                      100,
                    );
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
                          setSelectedCategoryId((current) =>
                            current === category.id ? '' : category.id,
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
            onMonthChange={handleMonthChange}
            onCardChange={handleCardChange}
            onCategoryChange={setSelectedCategoryId}
          />

          <InvoiceItemsList
            items={filteredInvoiceItems}
            total={filteredInvoiceTotal}
            loading={loadingInvoice || loadingCards || loadingCategories}
            error={errorInvoice}
            onRetry={() => void invoiceQuery.refetch()}
            onNewPurchase={() => navigate('/transactions/new')}
            onItemActionClick={handleInstallmentActionClick}
          />

          <div className="space-y-2 pb-4 pt-1">
            <Button
              type="button"
              size="lg"
              disabled={isPayInvoiceDisabled}
              loading={payInvoiceMutation.isPending}
              onClick={() => setPayInvoiceDialogOpen(true)}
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
                disabled={reopenInvoiceMutation.isPending}
                loading={reopenInvoiceMutation.isPending}
                onClick={() => setReopenInvoiceDialogOpen(true)}
                leftIcon={<RotateCcw aria-hidden="true" className="h-4 w-4" />}
                className="h-12 w-full rounded-xl text-[0.86rem]"
              >
                Reabrir fatura
              </Button>
            ) : null}
          </div>
        </div>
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
