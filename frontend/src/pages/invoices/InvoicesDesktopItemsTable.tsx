import {
  Ban,
  CheckCircle2,
  MoreHorizontal,
  Receipt,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { type InstallmentAction } from '@/hooks/useInvoicesQuery';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type InvoiceInstallment } from '@/types/invoice';
import { formatIsoDateToBr } from './invoicesHelpers';

export function InvoiceItemsTable({
  actionLoading = false,
  categoryFilterActive,
  filteredTotal,
  items,
  onCancelRecurring,
  onInstallmentAction,
  onNewPurchase,
}: {
  actionLoading?: boolean;
  categoryFilterActive: boolean;
  filteredTotal: number;
  items: InvoiceInstallment[];
  onCancelRecurring: (item: InvoiceInstallment) => void;
  onInstallmentAction: (
    action: InstallmentAction,
    item: InvoiceInstallment,
  ) => void;
  onNewPurchase: () => void;
}) {
  const { formatCurrency, formatDateLabel } = usePreferences();

  return (
    <section
      className="space-y-3"
      aria-labelledby="desktop-invoice-items-title"
    >
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2
            id="desktop-invoice-items-title"
            className="text-base font-semibold text-app-text"
          >
            Itens da fatura
          </h2>
          <p className="mt-1 text-xs text-app-muted">
            {items.length} {items.length === 1 ? 'compra' : 'compras'}
            {categoryFilterActive ? ' na categoria selecionada' : ''}
          </p>
        </div>

        <p className="currency-value shrink-0 text-sm text-app-muted">
          {categoryFilterActive ? 'Subtotal' : 'Total'}:{' '}
          <strong className="text-app-text">
            {formatCurrency(filteredTotal)}
          </strong>
        </p>
      </div>

      {items.length > 0 ? (
        <div className="overflow-hidden rounded-2xl border border-app-border bg-app-surface/45 shadow-lg shadow-black/10">
          <table className="w-full table-fixed text-left text-sm">
            <colgroup>
              <col className="w-[39%] xl:w-[29%]" />
              <col className="hidden w-[20%] xl:table-column" />
              <col className="w-[19%] xl:w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[20%] xl:w-[16%]" />
              <col className="w-[8%] xl:w-[5%]" />
            </colgroup>
            <thead className="bg-app-elevated/40 text-xs text-app-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Compra</th>
                <th className="hidden px-4 py-3 font-semibold xl:table-cell">
                  Categoria
                </th>
                <th className="px-4 py-3 font-semibold">Data</th>
                <th className="px-4 py-3 font-semibold">Parcela</th>
                <th className="px-4 py-3 text-right font-semibold">Valor</th>
                <th className="px-3 py-3 text-right font-semibold">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="border-t border-app-border transition-colors hover:bg-app-elevated/30"
                >
                  <td className="px-4 py-3">
                    <p className="truncate font-semibold text-app-text">
                      {item.description}
                    </p>
                    <p className="mt-1 truncate text-xs text-app-muted xl:hidden">
                      {item.category.name}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 text-app-muted xl:table-cell">
                    <span className="block truncate">{item.category.name}</span>
                  </td>
                  <td className="px-4 py-3 text-app-muted">
                    <time dateTime={item.transaction.purchaseDate}>
                      {formatDateLabel(
                        formatIsoDateToBr(item.transaction.purchaseDate),
                      )}
                    </time>
                  </td>
                  <td className="px-4 py-3 text-app-muted">
                    <div className="flex items-center gap-2">
                      <span>
                        {item.transaction.recurringTransactionId ? (
                          <span className="inline-flex items-center gap-1 font-medium text-brand-400">
                            <Repeat
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                            Recorrente
                          </span>
                        ) : item.totalInstallments > 1 ? (
                          `${item.installmentNumber}/${item.totalInstallments}`
                        ) : (
                          'À vista'
                        )}
                      </span>
                      <Badge
                        variant={item.status === 'PAID' ? 'success' : 'muted'}
                        className="px-1.5 py-0 text-[0.62rem] leading-tight"
                      >
                        {item.status === 'PAID' ? 'Paga' : 'Aberta'}
                      </Badge>
                    </div>
                  </td>
                  <td className="currency-value px-4 py-3 text-right font-semibold text-app-text">
                    {formatCurrency(item.amount)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <InvoiceItemActionsMenu
                      actionLoading={actionLoading}
                      item={item}
                      onCancelRecurring={onCancelRecurring}
                      onInstallmentAction={onInstallmentAction}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={<Receipt aria-hidden="true" className="h-5 w-5" />}
          title={
            categoryFilterActive
              ? 'Nenhuma compra nesta categoria'
              : 'Nenhum item nesta fatura'
          }
          description={
            categoryFilterActive
              ? 'Escolha outra categoria ou remova o filtro.'
              : 'As compras lançadas para este mês aparecerão aqui.'
          }
          action={
            categoryFilterActive ? undefined : (
              <Button type="button" size="sm" onClick={onNewPurchase}>
                Novo lançamento
              </Button>
            )
          }
        />
      )}
    </section>
  );
}

function InvoiceItemActionsMenu({
  actionLoading = false,
  item,
  onCancelRecurring,
  onInstallmentAction,
}: {
  actionLoading?: boolean;
  item: InvoiceInstallment;
  onCancelRecurring: (item: InvoiceInstallment) => void;
  onInstallmentAction: (
    action: InstallmentAction,
    item: InvoiceInstallment,
  ) => void;
}) {
  const [open, setOpen] = useState(false);
  const isOpenStatus = item.status === 'OPEN';
  const isRecurring = Boolean(item.transaction.recurringTransactionId);

  function handleSelectAction(action: InstallmentAction) {
    setOpen(false);
    onInstallmentAction(action, item);
  }

  function handleCancelRecurring() {
    setOpen(false);
    onCancelRecurring(item);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Abrir ações de ${item.description}`}
          aria-expanded={open}
          disabled={actionLoading}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-elevated hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-60 overflow-hidden rounded-xl border border-app-border bg-app-surface p-1.5 shadow-2xl shadow-black/40"
      >
        {isOpenStatus ? (
          <>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleSelectAction('pay')}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-app-text transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-brand-400"
              />
              <span>Marcar como paga</span>
            </button>

            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleSelectAction('cancel')}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-400 transition-colors hover:bg-danger-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Ban aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Cancelar parcela</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={actionLoading}
            onClick={() => handleSelectAction('reopen')}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-app-text transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-brand-400"
            />
            <span>Reabrir parcela</span>
          </button>
        )}

        {isRecurring ? (
          <button
            type="button"
            disabled={actionLoading}
            onClick={handleCancelRecurring}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-400 transition-colors hover:bg-danger-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Repeat aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>Cancelar assinatura recorrente</span>
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

export function InvoicesDesktopLoadingState() {
  return (
    <div className="space-y-6" aria-label="Carregando fatura">
      <section className="grid gap-6 xl:grid-cols-12">
        {[5, 7].map((columns) => (
          <div
            key={columns}
            className={cn(
              'min-h-[22rem] animate-pulse rounded-2xl border border-app-border bg-app-surface/45',
              columns === 5 ? 'xl:col-span-5' : 'xl:col-span-7',
            )}
          />
        ))}
      </section>

      <section className="space-y-3">
        <div className="h-5 w-36 animate-pulse rounded-full bg-app-elevated" />
        <div className="overflow-hidden rounded-2xl border border-app-border bg-app-surface/45">
          {[0, 1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_8rem_6rem_8rem_3rem] items-center gap-4 border-t border-app-border px-4 first:border-t-0"
            >
              {[0, 1, 2, 3, 4].map((column) => (
                <div
                  key={column}
                  className="h-3 animate-pulse rounded-full bg-app-elevated"
                />
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
