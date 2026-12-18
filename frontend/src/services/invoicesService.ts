import { api } from '@/lib/api';
import { type Invoice, type InvoiceFilters } from '@/types/invoice';
import { type ApiResponse, unwrapResponseData } from '@/utils/apiResponse';

export type PayInvoicePayload = {
  month: number;
  year: number;
  creditCardId?: string;
};

export type PayInvoiceResult = {
  month: number;
  year: number;
  creditCardId: string | null;
  paidCount: number;
};

export type ReopenInvoiceResult = {
  month: number;
  year: number;
  creditCardId: string | null;
  reopenedCount: number;
};

export async function getInvoice(filters: InvoiceFilters) {
  const response = await api.get<ApiResponse<Invoice>>('/invoices', {
    params: filters,
  });

  return unwrapResponseData(response.data);
}

export async function payInvoice(payload: PayInvoicePayload) {
  const response = await api.patch<ApiResponse<PayInvoiceResult>>(
    '/invoices/pay',
    payload,
  );

  return unwrapResponseData(response.data);
}

export async function reopenInvoice(payload: PayInvoicePayload) {
  const response = await api.patch<ApiResponse<ReopenInvoiceResult>>(
    '/invoices/reopen',
    payload,
  );

  return unwrapResponseData(response.data);
}
