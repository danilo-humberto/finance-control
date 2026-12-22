import { type InvoiceFilterOption } from '@/components/invoices/InvoiceFilters';
import { type InvoiceSummaryData } from '@/components/invoices/InvoiceSummaryCard';
import { type CreditCard as CreditCardType } from '@/types/credit-card';
import { type Invoice, type InvoiceInstallment } from '@/types/invoice';
import { getCardLogo } from '@/utils/cardBrand';
import {
  addMonthsToMonthYear,
  getCurrentMonthYear,
  getInvoiceClosingDateLabel,
  getInvoiceDueDateLabel,
} from '@/utils/invoiceCycle';
import { getFallbackCategoryColor } from '@/utils/monthlyCategoryChart';

export type InvoiceFeedbackMessage = {
  tone: 'error' | 'success' | 'info';
  message: string;
} | null;

export type InvoiceCategoryBreakdown = {
  id: string;
  name: string;
  amount: number;
  percentage: number;
  color: string;
};

const defaultColor = '#22c55e';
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

export function getMonthKey(month: number, year: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getMonthOptions(
  month: number,
  year: number,
): InvoiceFilterOption[] {
  return Array.from({ length: 25 }, (_item, index) => {
    const optionDate = addMonthsToMonthYear({ month, year }, index - 12);

    return {
      id: getMonthKey(optionDate.month, optionDate.year),
      label: `${monthLabels[optionDate.month - 1]}/${optionDate.year}`,
    };
  });
}

export function parseMonthKey(value: string) {
  const [year, month] = value.split('-').map(Number);

  if (!Number.isInteger(month) || !Number.isInteger(year)) {
    return getCurrentMonthYear();
  }

  return { month, year };
}

export function parseInvoiceMonthYearParams(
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

export function buildInvoiceSummary(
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

export function buildCategoryBreakdown(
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

export function formatIsoDateToBr(value: string) {
  const [date] = value.split('T');
  const [year, month, day] = date.split('-');

  if (!year || !month || !day) {
    return value;
  }

  return `${day}/${month}/${year}`;
}
