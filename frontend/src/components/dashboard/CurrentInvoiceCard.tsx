import { Badge } from '@/components/ui/Badge';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type DashboardCurrentInvoice } from '@/types/dashboard';
import { getLimitUsageTone } from '@/utils/semanticColors';
import { ChevronRight, ScanLine } from 'lucide-react';
import { Link } from 'react-router-dom';

type CurrentInvoiceCardProps = {
  invoice: DashboardCurrentInvoice;
};

const statusLabel: Record<DashboardCurrentInvoice['status'], string> = {
  OPEN: 'Aberta',
  PAID: 'Paga',
  CANCELED: 'Cancelada',
};

const statusVariant: Record<
  DashboardCurrentInvoice['status'],
  'neutral' | 'success' | 'danger'
> = {
  OPEN: 'neutral',
  PAID: 'success',
  CANCELED: 'danger',
};

export function CurrentInvoiceCard({ invoice }: CurrentInvoiceCardProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();
  const progress = Math.min(Math.max(invoice.usedPercentage, 0), 100);
  const limitTone = getLimitUsageTone(invoice.usedPercentage);
  const invoiceUrl = `/invoices?creditCardId=${encodeURIComponent(
    invoice.creditCardId,
  )}&month=${invoice.month}&year=${invoice.year}`;

  return (
    <article className="invoice-card-surface w-[min(19rem,calc(100vw-5.5rem))] shrink-0 snap-start rounded-2xl border border-app-border p-3.5 shadow-lg shadow-black/15 dark:shadow-black/25">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white shadow-md shadow-black/20"
            style={{ backgroundColor: invoice.cardColor }}
            aria-hidden="true"
          >
            {invoice.cardLogo}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-base font-semibold text-app-text">
                {invoice.cardName}
              </h3>
              <Badge
                variant={statusVariant[invoice.status]}
                className="shrink-0 px-1.5 py-0 text-[0.6rem]"
              >
                {statusLabel[invoice.status]}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[0.82rem] text-app-muted">
        Vencimento dia {formatDateLabel(invoice.dueDate)}
      </p>

      <strong className="currency-hero mt-2.5 block font-bold tracking-normal text-app-text">
        {formatCurrency(invoice.openAmount)}
      </strong>
      {invoice.status === 'PAID' && invoice.paidAmount > 0 ? (
        <p className="currency-value mt-1 text-xs text-success-text">
          Fatura paga ({formatCurrency(invoice.paidAmount)})
        </p>
      ) : null}

      <div className="mt-3 flex items-center justify-between gap-3 text-[0.68rem]">
        <span className={cn('font-medium', limitTone.textClass)}>
          {progress}% utilizado
        </span>
        <span className="currency-value text-app-muted">
          Limite: {formatCurrency(invoice.limit)}
        </span>
      </div>

      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-app-elevated"
        role="progressbar"
        aria-label={`Uso do limite do cartão ${invoice.cardName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div
          className={cn('h-full rounded-full transition-all', limitTone.barClass)}
          style={{ width: `${progress}%` }}
        />
      </div>

      <Link
        to={invoiceUrl}
        className={cn(
          'mt-4 flex h-10 items-center justify-center gap-2 rounded-xl border border-app-border bg-app-elevated/80 px-3 text-[0.82rem] font-semibold text-app-text transition-colors',
          'hover:border-accent-border hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
        )}
      >
        <ScanLine aria-hidden="true" className="h-4 w-4 text-neutral-text" />
        Ver fatura
        <ChevronRight aria-hidden="true" className="ml-auto h-5 w-5 text-neutral-text" />
      </Link>
    </article>
  );
}
