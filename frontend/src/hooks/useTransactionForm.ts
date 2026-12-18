import { useCallback, useEffect, useMemo, useState } from 'react';

import { type PaymentMode } from '@/components/transactions/PaymentMethodCard';
import {
  type PurchaseCardOption,
  type PurchaseCategoryOption,
} from '@/components/transactions/PurchaseDetailsCard';
import { useCategoriesQuery } from '@/hooks/useCategoriesQuery';
import { useCreditCardsQuery } from '@/hooks/useCreditCardsQuery';
import { usePreferences } from '@/hooks/usePreferences';
import { useTransactionQuery } from '@/hooks/useTransactionsQuery';
import {
  type PaymentMethod,
  type TransactionType,
} from '@/types/transaction';
import {
  formatCurrencyInput,
  getCardLogo,
  getInvoiceOptions,
  getTodayIsoDate,
  parseCurrencyInput,
  toIsoDate,
} from '@/utils/transactionForm';

const defaultColor = '#22c55e';

type UseTransactionFormParams = {
  initialPaymentMode?: PaymentMode;
  transactionId?: string;
  getErrorMessage: (error: unknown) => string;
};

export function useTransactionForm({
  initialPaymentMode = 'cash',
  transactionId,
  getErrorMessage,
}: UseTransactionFormParams) {
  const { formatCurrency } = usePreferences();
  const isEditMode = Boolean(transactionId);
  const categoriesQuery = useCategoriesQuery();
  const creditCardsQuery = useCreditCardsQuery();
  const transactionQuery = useTransactionQuery(transactionId);
  const allCards = creditCardsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const transactionToEdit = transactionQuery.data ?? null;

  const [transactionType, setTransactionType] =
    useState<TransactionType>('EXPENSE');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('CREDIT_CARD');
  const [selectedCardId, setSelectedCardId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('current');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getTodayIsoDate);
  const [paymentMode, setPaymentMode] =
    useState<PaymentMode>(initialPaymentMode);
  const [installmentCount, setInstallmentCount] = useState(1);
  const [note, setNote] = useState('');
  const [hydratedTransactionId, setHydratedTransactionId] = useState<
    string | null
  >(null);
  const [hydratedInvoiceTransactionId, setHydratedInvoiceTransactionId] =
    useState<string | null>(null);

  const loadingCards = creditCardsQuery.isPending;
  const loadingCategories = categoriesQuery.isPending;
  const loadingTransaction = isEditMode && transactionQuery.isPending;
  const errorCards = creditCardsQuery.isError
    ? getErrorMessage(creditCardsQuery.error)
    : null;
  const errorCategories = categoriesQuery.isError
    ? getErrorMessage(categoriesQuery.error)
    : null;
  const transactionError =
    isEditMode && transactionQuery.isError
      ? getErrorMessage(transactionQuery.error)
      : null;

  const activeCards = useMemo(
    () => allCards.filter((card) => card.isActive !== false),
    [allCards],
  );

  const amountValue = useMemo(() => parseCurrencyInput(amount), [amount]);
  const summaryInstallments =
    paymentMethod === 'CREDIT_CARD' && paymentMode === 'installments'
      ? installmentCount
      : 1;

  const selectedCard = useMemo(
    () => activeCards.find((card) => card.id === selectedCardId),
    [activeCards, selectedCardId],
  );

  const cardOptions = useMemo<PurchaseCardOption[]>(
    () =>
      activeCards.map((card) => ({
        id: card.id,
        name: card.name,
        logo: getCardLogo(card.name) || 'CC',
        color: card.color || defaultColor,
      })),
    [activeCards],
  );

  const rootCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          category.type === transactionType && !category.parentId,
      ),
    [categories, transactionType],
  );

  const categoryOptions = useMemo<PurchaseCategoryOption[]>(
    () =>
      rootCategories.map((category) => ({
        id: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color || defaultColor,
      })),
    [rootCategories],
  );

  const availableSubcategories = useMemo(
    () =>
      selectedCategoryId
        ? categories.filter(
            (category) =>
              category.type === transactionType &&
              category.parentId === selectedCategoryId,
          )
        : [],
    [categories, selectedCategoryId, transactionType],
  );

  const subcategoryOptions = useMemo<PurchaseCategoryOption[]>(
    () =>
      availableSubcategories.map((category) => ({
        id: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color || defaultColor,
      })),
    [availableSubcategories],
  );

  const invoiceOptions = useMemo(() => {
    const options = getInvoiceOptions(purchaseDate, selectedCard);
    const originalInvoiceMonth = transactionToEdit?.invoiceStartMonth;
    const originalInvoiceYear = transactionToEdit?.invoiceStartYear;

    if (
      !isEditMode ||
      !originalInvoiceMonth ||
      !originalInvoiceYear ||
      options.some(
        (option) =>
          option.month === originalInvoiceMonth &&
          option.year === originalInvoiceYear,
      )
    ) {
      return options;
    }

    return [
      ...options,
      {
        id: 'original',
        label: 'Fatura original',
        detail: `${String(originalInvoiceMonth).padStart(2, '0')}/${originalInvoiceYear}`,
        month: originalInvoiceMonth,
        year: originalInvoiceYear,
      },
    ];
  }, [isEditMode, purchaseDate, selectedCard, transactionToEdit]);

  useEffect(() => {
    if (
      !isEditMode ||
      !transactionToEdit ||
      hydratedTransactionId === transactionToEdit.id
    ) {
      return;
    }

    setTransactionType(transactionToEdit.transactionType);
    setPaymentMethod(transactionToEdit.paymentMethod);
    setDescription(transactionToEdit.description);
    setAmount(formatCurrency(Math.abs(transactionToEdit.amount)));
    setPurchaseDate(toIsoDate(transactionToEdit.purchaseDate));
    setPaymentMode(
      transactionToEdit.recurringTransactionId
        ? 'recurring'
        : transactionToEdit.paymentMethod === 'CREDIT_CARD' &&
            transactionToEdit.installmentsCount > 1
          ? 'installments'
          : 'cash',
    );
    setInstallmentCount(Math.max(transactionToEdit.installmentsCount || 1, 1));
    setSelectedCardId(transactionToEdit.creditCardId ?? '');
    setSelectedCategoryId(transactionToEdit.categoryId);
    setSelectedSubcategoryId(transactionToEdit.subcategoryId ?? '');
    setSelectedInvoiceId('current');
    setNote(transactionToEdit.notes ?? '');
    setHydratedTransactionId(transactionToEdit.id);
    setHydratedInvoiceTransactionId(null);
  }, [
    formatCurrency,
    hydratedTransactionId,
    isEditMode,
    transactionToEdit,
  ]);

  useEffect(() => {
    if (
      !isEditMode ||
      !transactionToEdit ||
      hydratedInvoiceTransactionId === transactionToEdit.id ||
      invoiceOptions.length === 0
    ) {
      return;
    }

    const originalInvoice = invoiceOptions.find(
      (invoice) =>
        invoice.month === transactionToEdit.invoiceStartMonth &&
        invoice.year === transactionToEdit.invoiceStartYear,
    );

    if (originalInvoice) {
      setSelectedInvoiceId(originalInvoice.id);
    }

    setHydratedInvoiceTransactionId(transactionToEdit.id);
  }, [
    hydratedInvoiceTransactionId,
    invoiceOptions,
    isEditMode,
    transactionToEdit,
  ]);

  useEffect(() => {
    if (paymentMethod !== 'CREDIT_CARD') {
      return;
    }

    setSelectedCardId((currentCardId) => {
      if (loadingCards || (isEditMode && activeCards.length === 0)) {
        return currentCardId;
      }

      if (activeCards.some((card) => card.id === currentCardId)) {
        return currentCardId;
      }

      return activeCards[0]?.id ?? '';
    });
  }, [activeCards, isEditMode, loadingCards, paymentMethod]);

  useEffect(() => {
    if (loadingCategories || (isEditMode && categories.length === 0)) {
      return;
    }

    setSelectedCategoryId((currentCategoryId) => {
      if (
        rootCategories.some((category) => category.id === currentCategoryId)
      ) {
        return currentCategoryId;
      }

      return rootCategories[0]?.id ?? '';
    });
  }, [categories.length, isEditMode, loadingCategories, rootCategories]);

  useEffect(() => {
    if (loadingCategories || (isEditMode && categories.length === 0)) {
      return;
    }

    setSelectedSubcategoryId((currentSubcategoryId) => {
      if (!currentSubcategoryId) {
        return '';
      }

      const exists = availableSubcategories.some(
        (sub) => sub.id === currentSubcategoryId,
      );

      return exists ? currentSubcategoryId : '';
    });
  }, [availableSubcategories, categories.length, isEditMode, loadingCategories]);

  const handleAmountChange = useCallback(
    (value: string) => {
      setAmount(formatCurrencyInput(value, formatCurrency));
    },
    [formatCurrency],
  );

  const handleTransactionTypeChange = useCallback((nextType: TransactionType) => {
    setTransactionType(nextType);

    if (nextType === 'INCOME') {
      setPaymentMethod((currentMethod) =>
        currentMethod === 'CREDIT_CARD' ? 'PIX' : currentMethod,
      );
      setPaymentMode((currentMode) =>
        currentMode === 'installments' ? 'cash' : currentMode,
      );
      setInstallmentCount(1);
    }
  }, []);

  const handlePaymentMethodChange = useCallback((nextMethod: PaymentMethod) => {
    setPaymentMethod(nextMethod);

    if (nextMethod !== 'CREDIT_CARD') {
      setPaymentMode((currentMode) =>
        currentMode === 'installments' ? 'cash' : currentMode,
      );
      setInstallmentCount(1);
    }
  }, []);

  const handlePaymentModeChange = useCallback((mode: PaymentMode) => {
    setPaymentMode(mode);

    if (mode === 'cash' || mode === 'recurring') {
      setInstallmentCount(1);
    }
  }, []);

  return {
    amount,
    amountValue,
    cardOptions,
    categoryOptions,
    subcategoryOptions,
    description,
    errorCards,
    errorCategories,
    handleAmountChange,
    handlePaymentMethodChange,
    handlePaymentModeChange,
    handleTransactionTypeChange,
    installmentCount,
    invoiceOptions,
    isEditMode,
    loadingCards,
    loadingCategories,
    loadingTransaction,
    note,
    paymentMethod,
    paymentMode,
    purchaseDate,
    selectedCardId,
    selectedCategoryId,
    selectedSubcategoryId,
    selectedInvoiceId,
    setDescription,
    setInstallmentCount,
    setNote,
    setPurchaseDate,
    setSelectedCardId,
    setSelectedCategoryId,
    setSelectedSubcategoryId,
    setSelectedInvoiceId,
    summaryInstallments,
    transactionError,
    transactionType,
  };
}
