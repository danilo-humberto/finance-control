import { type CreateRecurringTransactionPayload } from '@/types/recurring-transaction';
import {
  type CreateTransactionPayload,
  type PaymentMethod,
  type TransactionType,
} from '@/types/transaction';
import { isIsoDate } from '@/utils/transactionForm';

type TransactionPayloadInvoiceOption = {
  id: string;
  month: number;
  year: number;
};

type BuildTransactionPayloadParams = {
  amountValue: number;
  description: string;
  invoiceOptions: TransactionPayloadInvoiceOption[];
  isEditMode: boolean;
  note: string;
  paymentMethod: PaymentMethod;
  purchaseDate: string;
  selectedCardId: string;
  selectedCategoryId: string;
  selectedSubcategoryId?: string | null;
  selectedInvoiceId: string;
  summaryInstallments: number;
  transactionType: TransactionType;
};

export function buildTransactionPayload({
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
}: BuildTransactionPayloadParams): CreateTransactionPayload {
  const trimmedDescription = description.trim();
  const trimmedNote = note.trim();
  const isCreditCard = paymentMethod === 'CREDIT_CARD';

  if (!trimmedDescription) {
    throw new Error('Informe a descrição do lançamento.');
  }

  if (!Number.isFinite(amountValue) || amountValue <= 0) {
    throw new Error('Informe um valor válido.');
  }

  if (!isIsoDate(purchaseDate)) {
    throw new Error('Selecione a data do lançamento.');
  }

  if (!selectedCategoryId) {
    throw new Error('Selecione uma categoria.');
  }

  if (transactionType === 'INCOME' && isCreditCard) {
    throw new Error('Receitas não podem ser lançadas no cartão de crédito.');
  }

  const payload: CreateTransactionPayload = {
    description: trimmedDescription,
    amount: amountValue,
    transactionType,
    paymentMethod,
    purchaseDate,
    categoryId: selectedCategoryId,
    installmentsCount: isCreditCard ? summaryInstallments : 1,
  };

  if (isCreditCard) {
    const selectedInvoice = invoiceOptions.find(
      (invoice) => invoice.id === selectedInvoiceId,
    );

    if (!selectedCardId) {
      throw new Error('Selecione um cartão.');
    }

    if (!selectedInvoice || !selectedInvoice.month || !selectedInvoice.year) {
      throw new Error('Selecione a fatura de destino.');
    }

    if (!Number.isInteger(summaryInstallments) || summaryInstallments < 1) {
      throw new Error('Informe uma quantidade válida de parcelas.');
    }

    payload.creditCardId = selectedCardId;
    payload.invoiceStartMonth = selectedInvoice.month;
    payload.invoiceStartYear = selectedInvoice.year;
  }

  if (selectedSubcategoryId) {
    payload.subcategoryId = selectedSubcategoryId;
  } else if (isEditMode) {
    payload.subcategoryId = null;
  }

  if (trimmedNote || isEditMode) {
    payload.notes = trimmedNote;
  }

  return payload;
}

type BuildRecurringTransactionPayloadParams = {
  amountValue: number;
  description: string;
  note: string;
  paymentMethod: PaymentMethod;
  purchaseDate: string;
  selectedCardId: string;
  selectedCategoryId: string;
  selectedSubcategoryId?: string | null;
  transactionType: TransactionType;
};

export function buildRecurringTransactionPayload({
  amountValue,
  description,
  note,
  paymentMethod,
  purchaseDate,
  selectedCardId,
  selectedCategoryId,
  selectedSubcategoryId,
  transactionType,
}: BuildRecurringTransactionPayloadParams): CreateRecurringTransactionPayload {
  const trimmedDescription = description.trim();
  const trimmedNote = note.trim();
  const isCreditCard = paymentMethod === 'CREDIT_CARD';

  if (!trimmedDescription) {
    throw new Error('Informe a descrição do lançamento.');
  }

  if (!Number.isFinite(amountValue) || amountValue <= 0) {
    throw new Error('Informe um valor válido.');
  }

  if (!isIsoDate(purchaseDate)) {
    throw new Error('Selecione a data do lançamento.');
  }

  if (!selectedCategoryId) {
    throw new Error('Selecione uma categoria.');
  }

  if (transactionType === 'INCOME' && isCreditCard) {
    throw new Error('Receitas recorrentes não podem usar cartão de crédito.');
  }

  if (isCreditCard && !selectedCardId) {
    throw new Error('Selecione um cartão.');
  }

  const [yearStr, monthStr, dayStr] = purchaseDate.split('-');
  const billingDay = Number(dayStr);
  const startDate = new Date(
    Date.UTC(Number(yearStr), Number(monthStr) - 1, billingDay, 12, 0, 0),
  ).toISOString();

  const payload: CreateRecurringTransactionPayload = {
    description: trimmedDescription,
    amount: amountValue,
    transactionType,
    paymentMethod,
    categoryId: selectedCategoryId,
    billingDay,
    startDate,
  };

  if (isCreditCard) {
    payload.creditCardId = selectedCardId;
  }

  if (selectedSubcategoryId) {
    payload.subcategoryId = selectedSubcategoryId;
  }

  if (trimmedNote) {
    payload.notes = trimmedNote;
  }

  return payload;
}
