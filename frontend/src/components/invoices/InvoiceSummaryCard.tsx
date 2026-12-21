import { Badge } from '@/components/ui/Badge';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type InstallmentStatus } from '@/types/invoice';
import { getLimitUsageTone } from '@/utils/semanticColors';
import { BarChart3, ChevronDown, ChevronUp, Info } from 'lucide-react';

export type InvoiceSummaryData = {
  cardName: string;
  cardLogo: string;
  cardColor: string;
  status: InstallmentStatus;
  dueDate: string;
  closingDate: string;
  total: number;
  limit: number;
  usedLimit: number;
  availableLimit: number;
  openAmount: number;
  paidAmount: number;
  usedPercentage: number;
};

type InvoiceSummaryCardProps = {
  invoice: InvoiceSummaryData;
  loadingCardInfo?: boolean;
  breakdownExpanded?: boolean;
  onBreakdownClick?: () => void;
};

const statusLabel: Record<InstallmentStatus, string> = {
  OPEN: 'Aberta',
  PAID: 'Paga',
  CANCELED: 'Cancelada',
};

const statusVariant: Record<
  InstallmentStatus,
  'neutral' | 'success' | 'danger'
> = {
  OPEN: 'neutral',
  PAID: 'success',
  CANCELED: 'danger',
};

export function InvoiceSummaryCard({
  invoice,
  loadingCardInfo = false,
  breakdownExpanded = false,
  onBreakdownClick,
}: InvoiceSummaryCardProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();
  const progress = Math.min(Math.max(invoice.usedPercentage, 0), 100);
  const limitTone = getLimitUsageTone(invoice.usedPercentage);

  return (
    <article className="invoice-card-surface rounded-2xl border border-app-border p-3 shadow-lg shadow-black/15 dark:shadow-black/25">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {loadingCardInfo ? (
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
          ) : (
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white shadow-md shadow-black/20"
              style={{ backgroundColor: invoice.cardColor }}
              aria-hidden="true"
            >
              {invoice.cardLogo}
            </div>
          )}

          <div className="flex min-w-0 items-center gap-2">
            {loadingCardInfo ? (
              <SkeletonBlock className="h-4 w-24 rounded-full" />
            ) : (
              <h2 className="truncate text-[0.92rem] font-semibold leading-none text-app-text">
                {invoice.cardName}
              </h2>
            )}
            <Badge
              variant={statusVariant[invoice.status]}
              className="ml-0.5 shrink-0 px-1.5 py-0 text-[0.58rem]"
            >
              {statusLabel[invoice.status]}
            </Badge>
          </div>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <p className="text-[0.72rem] leading-4 text-app-muted">Vencimento</p>
          {loadingCardInfo ? (
            <SkeletonBlock className="mt-1 h-5 w-16 rounded-full" />
          ) : (
            <p className="mt-0.5 truncate text-[1rem] font-bold leading-tight text-app-text">
              {formatDateLabel(invoice.dueDate)}
            </p>
          )}
        </div>

        <div className="min-w-0 border-l border-app-border pl-3">
          <p className="text-[0.72rem] leading-4 text-app-muted">
            Fechamento
          </p>
          <div className="mt-0.5 flex items-center gap-1.5">
            {loadingCardInfo ? (
              <SkeletonBlock className="h-4 w-16 rounded-full" />
            ) : (
              <>
                <p className="truncate text-[0.82rem] font-semibold leading-tight text-app-text">
                  {formatDateLabel(invoice.closingDate)}
                </p>
                <Info aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-text" />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 border-t border-app-border pt-3">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <p className="text-[0.72rem] leading-4 text-app-muted">
              Total da fatura
            </p>
            <strong className="currency-hero mt-1 block font-bold text-app-text">
              {formatCurrency(invoice.total)}
            </strong>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-[0.72rem] leading-4 text-app-muted">Limite</p>
            {loadingCardInfo ? (
              <SkeletonBlock className="ml-auto mt-1 h-4 w-20 rounded-full" />
            ) : (
              <p className="currency-value mt-1 text-[0.82rem] font-semibold leading-tight text-app-text">
                {formatCurrency(invoice.limit)}
              </p>
            )}
          </div>
        </div>

        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-app-elevated"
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

        <p className={cn('mt-2 text-[0.68rem] font-medium', limitTone.textClass)}>
          {progress}% utilizado
        </p>
      </div>

      {onBreakdownClick ? (
        <button
          type="button"
          onClick={onBreakdownClick}
          aria-expanded={breakdownExpanded}
          className={cn(
            'mt-3.5 flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-app-border bg-app-elevated/80 px-3 py-2 text-left text-[0.76rem] font-semibold text-app-text transition-colors',
            'hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
          )}
        >
          <BarChart3 aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-text" />
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="currency-value">
              Aberto: {formatCurrency(invoice.openAmount)}
            </span>
            <span aria-hidden="true" className="text-app-muted">•</span>
            <span className="currency-value text-success-text">
              Pago: {formatCurrency(invoice.paidAmount)}
            </span>
          </span>
          {breakdownExpanded ? (
            <ChevronUp aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-text" />
          ) : (
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-text" />
          )}
        </button>
      ) : (
        <div className="mt-3.5 flex min-h-[40px] w-full items-center gap-2 rounded-xl border border-app-border bg-app-elevated/80 px-3 py-2 text-[0.76rem] font-semibold text-app-text">
          <BarChart3 aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-text" />
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="currency-value">
              Aberto: {formatCurrency(invoice.openAmount)}
            </span>
            <span aria-hidden="true" className="text-app-muted">•</span>
            <span className="currency-value text-success-text">
              Pago: {formatCurrency(invoice.paidAmount)}
            </span>
          </span>
        </div>
      )}
    </article>
  );
}

function SkeletonBlock({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-pulse bg-app-elevated', className)}
    />
  );
}
