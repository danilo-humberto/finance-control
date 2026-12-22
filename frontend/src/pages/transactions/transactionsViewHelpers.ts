import { type TransactionListItemData } from '@/components/transactions/TransactionListItem';
import { type TransactionFilter } from '@/components/transactions/TransactionsFilters';
import {
  type PaymentMethod,
  type Transaction,
  type TransactionFilters as ApiTransactionFilters,
} from '@/types/transaction';

export type TransactionFeedbackMessage = {
  tone: 'error' | 'success' | 'info';
  message: string;
} | null;

export type TransactionGroupData = {
  key: 'future' | 'today' | 'yesterday' | 'week' | 'older';
  label: string;
  transactions: TransactionListItemData[];
};

const groupOrder: TransactionGroupData['key'][] = [
  'future',
  'today',
  'yesterday',
  'week',
  'older',
];

const paymentMethodLabel: Record<PaymentMethod, string> = {
  CREDIT_CARD: 'Cartão',
  DEBIT: 'Débito',
  CASH: 'Dinheiro',
  PIX: 'Pix',
  OTHER: 'Outro',
};

function getTomorrowIsoDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getFilterParams(
  activeFilter: TransactionFilter,
  debouncedSearch: string,
): ApiTransactionFilters {
  const baseParams: ApiTransactionFilters = {
    includeFuture: activeFilter === 'future',
  };

  if (debouncedSearch) {
    baseParams.search = debouncedSearch;
  }

  if (activeFilter === 'future') {
    baseParams.startDate = getTomorrowIsoDate();
    return baseParams;
  }

  if (activeFilter === 'income') {
    return { ...baseParams, transactionType: 'INCOME' };
  }

  if (activeFilter === 'expense') {
    return { ...baseParams, transactionType: 'EXPENSE' };
  }

  if (activeFilter === 'card') {
    return { ...baseParams, paymentMethod: 'CREDIT_CARD' };
  }

  if (activeFilter === 'pix') {
    return { ...baseParams, paymentMethod: 'PIX' };
  }

  return baseParams;
}

function parseDate(value: string) {
  const [date] = value.split('T');
  const [year, month, day] = date.split('-').map(Number);

  return new Date(year, month - 1, day);
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isSameDay(firstDate: Date, secondDate: Date) {
  return startOfDay(firstDate).getTime() === startOfDay(secondDate).getTime();
}

function getGroupKey(date: Date): TransactionGroupData['key'] {
  const today = startOfDay(new Date());
  const targetDate = startOfDay(date);
  const dayDiff = Math.round(
    (today.getTime() - targetDate.getTime()) / 86_400_000,
  );

  if (dayDiff < 0) {
    return 'future';
  }

  if (dayDiff === 0) {
    return 'today';
  }

  if (dayDiff === 1) {
    return 'yesterday';
  }

  if (dayDiff > 1 && dayDiff <= 7) {
    return 'week';
  }

  return 'older';
}

function formatLongDate(date: Date) {
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
  });
}

function getGroupLabel(key: TransactionGroupData['key']) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (key === 'future') {
    return 'Futuros / Agendados';
  }

  if (key === 'today') {
    return `Hoje, ${formatLongDate(today)}`;
  }

  if (key === 'yesterday') {
    return `Ontem, ${formatLongDate(yesterday)}`;
  }

  if (key === 'week') {
    return 'Esta semana';
  }

  return 'Anteriores';
}

function formatDateLabel(value: string) {
  const date = parseDate(value);

  return `${String(date.getDate()).padStart(2, '0')}/${String(
    date.getMonth() + 1,
  ).padStart(2, '0')}/${date.getFullYear()}`;
}

function getTimeLabel(transaction: Transaction) {
  if (transaction.createdAt) {
    const createdAt = new Date(transaction.createdAt);
    const purchaseDate = parseDate(transaction.purchaseDate);

    if (isSameDay(createdAt, purchaseDate)) {
      return createdAt.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }

  return formatDateLabel(transaction.purchaseDate);
}

function getPaymentLabel(transaction: Transaction) {
  if (transaction.creditCard?.name) {
    return transaction.creditCard.name;
  }

  return (
    paymentMethodLabel[transaction.paymentMethod] ?? transaction.paymentMethod
  );
}

export function toListItem(transaction: Transaction): TransactionListItemData {
  return {
    id: transaction.id,
    description: transaction.description,
    categoryName: transaction.category?.name ?? 'Categoria',
    subcategoryName: transaction.subcategory?.name,
    categoryIcon: transaction.category?.icon,
    categoryColor: transaction.category?.color,
    paymentLabel: getPaymentLabel(transaction),
    paymentMethod: transaction.paymentMethod,
    amount: Math.abs(transaction.amount),
    transactionType: transaction.transactionType,
    timeLabel: getTimeLabel(transaction),
    isRecurring: Boolean(transaction.recurringTransactionId),
    recurringTransactionId: transaction.recurringTransactionId,
  };
}

export function groupTransactions(
  transactions: Transaction[],
): TransactionGroupData[] {
  const groupedTransactions = new Map<
    TransactionGroupData['key'],
    TransactionListItemData[]
  >();

  for (const transaction of transactions) {
    const groupKey = getGroupKey(parseDate(transaction.purchaseDate));
    const currentTransactions = groupedTransactions.get(groupKey) ?? [];
    groupedTransactions.set(groupKey, [
      ...currentTransactions,
      toListItem(transaction),
    ]);
  }

  return groupOrder
    .map((groupKey) => ({
      key: groupKey,
      label: getGroupLabel(groupKey),
      transactions: groupedTransactions.get(groupKey) ?? [],
    }))
    .filter((group) => group.transactions.length > 0);
}
