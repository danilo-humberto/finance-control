import { isAxiosError } from 'axios';
import { useEffect, useState, type FormEvent } from 'react';

import { AuthMessage } from '@/components/auth/AuthMessage';
import { type PaymentMode } from '@/components/transactions/PaymentMethodCard';
import {
  TransactionForm,
  type TransactionFormPresentation,
} from '@/components/transactions/TransactionForm';
import { TransactionFormSkeleton } from '@/components/transactions/TransactionFormSkeleton';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/contexts/ToastContext';
import { useCreateRecurringTransactionMutation } from '@/hooks/useRecurringTransactionsQuery';
import { useTransactionForm } from '@/hooks/useTransactionForm';
import {
  useCreateTransactionMutation,
  useUpdateTransactionMutation,
} from '@/hooks/useTransactionsQuery';
import { type CreateTransactionPayload } from '@/types/transaction';
import {
  buildRecurringTransactionPayload,
  buildTransactionPayload,
} from '@/utils/transactionPayload';

type TransactionFormControllerProps = {
  initialPaymentMode?: PaymentMode;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess: () => void;
  presentation?: TransactionFormPresentation;
  transactionId?: string;
};

function getApiErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    const responseMessage = error.response?.data?.message;

    if (!error.response) {
      return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
    }

    if (Array.isArray(responseMessage)) {
      return responseMessage.join(' ');
    }

    if (typeof responseMessage === 'string' && responseMessage.trim()) {
      return responseMessage;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Não foi possível concluir a ação. Tente novamente em instantes.';
}

export function TransactionFormController({
  initialPaymentMode,
  onCancel,
  onDirtyChange,
  onSubmittingChange,
  onSuccess,
  presentation = 'page',
  transactionId,
}: TransactionFormControllerProps) {
  const { toast } = useToast();
  const createTransactionMutation = useCreateTransactionMutation();
  const updateTransactionMutation = useUpdateTransactionMutation();
  const createRecurringTransactionMutation =
    useCreateRecurringTransactionMutation();
  const {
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
  } = useTransactionForm({
    initialPaymentMode,
    transactionId,
    getErrorMessage: getApiErrorMessage,
  });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isSubmitting =
    createTransactionMutation.isPending ||
    updateTransactionMutation.isPending ||
    createRecurringTransactionMutation.isPending;

  useEffect(() => {
    onSubmittingChange?.(isSubmitting);
  }, [isSubmitting, onSubmittingChange]);

  function markDirty() {
    onDirtyChange?.(true);
  }

  function handleDescriptionChange(value: string) {
    markDirty();
    setDescription(value);
  }

  function handlePurchaseAmountChange(value: string) {
    markDirty();
    handleAmountChange(value);
  }

  function handlePurchaseDateChange(value: string) {
    markDirty();
    setPurchaseDate(value);
  }

  function handleCardChange(value: string) {
    markDirty();
    setSelectedCardId(value);
  }

  function handleCategoryChange(value: string) {
    markDirty();
    setSelectedCategoryId(value);
  }

  function handleSubcategoryChange(value: string) {
    markDirty();
    setSelectedSubcategoryId(value);
  }

  function handleInvoiceChange(value: string) {
    markDirty();
    setSelectedInvoiceId(value);
  }

  function handlePaymentMethodSelect(value: typeof paymentMethod) {
    markDirty();
    handlePaymentMethodChange(value);
  }

  function handleTransactionTypeSelect(value: typeof transactionType) {
    markDirty();
    handleTransactionTypeChange(value);
  }

  function handlePaymentModeSelect(value: typeof paymentMode) {
    markDirty();
    handlePaymentModeChange(value);
  }

  function handleInstallmentCountChange(value: number) {
    markDirty();
    setInstallmentCount(value);
  }

  function handleNoteChange(value: string) {
    markDirty();
    setNote(value);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    setSubmitError(null);

    if (!isEditMode && paymentMode === 'recurring') {
      let recurringPayload;

      try {
        recurringPayload = buildRecurringTransactionPayload({
          amountValue,
          description,
          note,
          paymentMethod,
          purchaseDate,
          selectedCardId,
          selectedCategoryId,
          selectedSubcategoryId,
          transactionType,
        });
      } catch (error) {
        const errorMsg = getApiErrorMessage(error);
        setSubmitError(errorMsg);
        toast.error(errorMsg);
        return;
      }

      try {
        await createRecurringTransactionMutation.mutateAsync(recurringPayload);
        onDirtyChange?.(false);
        toast.create('Assinatura recorrente criada com sucesso.');
        onSuccess();
      } catch (error) {
        const errorMsg = getApiErrorMessage(error);
        setSubmitError(errorMsg);
        toast.error(errorMsg);
      }
      return;
    }

    let payload: CreateTransactionPayload;

    try {
      payload = buildTransactionPayload({
        amountValue,
        description,
        invoiceOptions,
        isEditMode,
        note,
        paymentMethod,
        purchaseDate,
        selectedCardId,
        selectedCategoryId,
        selectedSubcategoryId,
        selectedInvoiceId,
        summaryInstallments,
        transactionType,
      });
    } catch (error) {
      const errorMsg = getApiErrorMessage(error);
      setSubmitError(errorMsg);
      toast.error(errorMsg);
      return;
    }

    try {
      if (isEditMode && transactionId) {
        await updateTransactionMutation.mutateAsync({
          id: transactionId,
          payload,
        });
        toast.edit('Transação atualizada com sucesso.');
      } else {
        await createTransactionMutation.mutateAsync(payload);
        toast.create('Transação criada com sucesso.');
      }

      onDirtyChange?.(false);
      onSuccess();
    } catch (error) {
      const errorMsg = getApiErrorMessage(error);
      setSubmitError(errorMsg);
      toast.error(errorMsg);
    }
  }

  if (isEditMode && loadingTransaction) {
    return <TransactionFormSkeleton presentation={presentation} />;
  }

  if (isEditMode && transactionError) {
    return (
      <div
        className={
          presentation === 'dialog'
            ? 'space-y-4 px-6 py-5'
            : 'mx-auto w-full max-w-md space-y-4'
        }
      >
        <AuthMessage tone="error">{transactionError}</AuthMessage>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Voltar
        </Button>
      </div>
    );
  }

  return (
    <TransactionForm
      amount={amount}
      amountValue={amountValue}
      cardOptions={cardOptions}
      categoryOptions={categoryOptions}
      subcategoryOptions={subcategoryOptions}
      description={description}
      errorCards={errorCards}
      errorCategories={errorCategories}
      installmentCount={installmentCount}
      invoiceOptions={invoiceOptions}
      isEditMode={isEditMode}
      isSubmitting={isSubmitting}
      loadingCards={loadingCards}
      loadingCategories={loadingCategories}
      note={note}
      paymentMethod={paymentMethod}
      paymentMode={paymentMode}
      presentation={presentation}
      purchaseDate={purchaseDate}
      selectedCardId={selectedCardId}
      selectedCategoryId={selectedCategoryId}
      selectedSubcategoryId={selectedSubcategoryId}
      selectedInvoiceId={selectedInvoiceId}
      submitError={submitError}
      summaryInstallments={summaryInstallments}
      transactionType={transactionType}
      onAmountChange={handlePurchaseAmountChange}
      onBack={onCancel}
      onCardChange={handleCardChange}
      onCategoryChange={handleCategoryChange}
      onPaymentMethodChange={handlePaymentMethodSelect}
      onSubcategoryChange={handleSubcategoryChange}
      onDescriptionChange={handleDescriptionChange}
      onInstallmentCountChange={handleInstallmentCountChange}
      onInvoiceChange={handleInvoiceChange}
      onNoteChange={handleNoteChange}
      onPaymentModeChange={handlePaymentModeSelect}
      onPurchaseDateChange={handlePurchaseDateChange}
      onTransactionTypeChange={handleTransactionTypeSelect}
      onSubmit={handleSubmit}
    />
  );
}
