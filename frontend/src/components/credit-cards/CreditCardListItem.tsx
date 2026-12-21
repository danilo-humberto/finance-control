import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { getLimitUsageTone } from '@/utils/semanticColors';
import { MoreHorizontal } from 'lucide-react';

import {
  CreditCardPreview,
  type CreditCardPreviewData,
} from './CreditCardPreview';

export type CreditCardListItemData = CreditCardPreviewData & {
  limit: number;
  used: number;
  currentInvoiceTotal: number;
  dueDateLabel: string;
  closingDay: number;
  dueDay: number;
};

type CreditCardListItemProps = {
  card: CreditCardListItemData;
  onMenuClick: (card: CreditCardListItemData) => void;
};

export function CreditCardListItem({
  card,
  onMenuClick,
}: CreditCardListItemProps) {
  const { formatCurrency, formatDateLabel } = usePreferences();
  const usedPercentage =
    card.limit > 0 ? Math.floor((card.used / card.limit) * 100) : 0;
  const progress = Math.min(Math.max(usedPercentage, 0), 100);
  const limitTone = getLimitUsageTone(usedPercentage);

  return (
    <article className="grid grid-cols-[5.75rem_1fr] gap-2.5 rounded-2xl border border-app-border bg-app-surface/75 p-2.5 shadow-lg shadow-black/15">
      <CreditCardPreview card={card} />

      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[0.92rem] font-semibold leading-5 text-app-text">
              {card.name}
            </h3>
          </div>

          <button
            type="button"
            aria-label={`Mais acoes do cartao ${card.name}`}
            onClick={() => onMenuClick(card)}
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-app-text transition-colors hover:bg-app-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-1.5 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[0.66rem] leading-3 text-app-muted">Fatura atual</p>
            <p className="currency-value text-[0.95rem] font-bold leading-5 text-app-text">
              {formatCurrency(card.currentInvoiceTotal)}
            </p>
            <p className="truncate text-[0.66rem] leading-3 text-app-muted">
              Vencimento {formatDateLabel(card.dueDateLabel)}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-[0.6rem] leading-3 text-app-muted">Limite</p>
            <p className="currency-value text-[0.7rem] font-semibold leading-3 text-app-text">
              {formatCurrency(card.limit)}
            </p>
            <p className="mt-0.5 text-[0.6rem] leading-3 text-app-muted">Utilizado</p>
            <p className={cn('currency-value text-[0.7rem] font-semibold leading-3', limitTone.textClass)}>
              {formatCurrency(card.used)}
            </p>
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-2">
          <div
            className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-app-elevated"
            role="progressbar"
            aria-label={`Uso do limite do cartao ${card.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className={cn(
                'h-full rounded-full transition-all',
                progress > 0 ? limitTone.barClass : 'bg-transparent',
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className={cn('w-8 shrink-0 text-right text-[0.66rem] font-medium tabular-nums', limitTone.textClass)}>
            {progress}%
          </span>
        </div>
      </div>
    </article>
  );
}
