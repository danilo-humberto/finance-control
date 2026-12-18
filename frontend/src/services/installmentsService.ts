import { api } from '@/lib/api';
import { type InvoiceInstallment } from '@/types/invoice';
import { type ApiResponse, unwrapResponseData } from '@/utils/apiResponse';

export async function markInstallmentAsPaid(id: string) {
  const response = await api.patch<ApiResponse<InvoiceInstallment>>(
    `/invoices/installments/${id}/pay`,
  );

  return unwrapResponseData(response.data);
}

export async function reopenInstallment(id: string) {
  const response = await api.patch<ApiResponse<InvoiceInstallment>>(
    `/invoices/installments/${id}/reopen`,
  );

  return unwrapResponseData(response.data);
}

export async function cancelInstallment(id: string) {
  const response = await api.patch<ApiResponse<InvoiceInstallment>>(
    `/invoices/installments/${id}/cancel`,
  );

  return unwrapResponseData(response.data);
}
