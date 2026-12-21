import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { getLimitUsageTone } from '@/utils/semanticColors';
import { FileText, PieChart, WalletCards, type LucideIcon } from 'lucide-react';

type CardsSummaryProps = {
  summary: CardsSummaryData;
  loading?: boolean;
};

export type CardsSummaryData = {
  totalLimit: number;
  usedLimit: number;
  availableLimit: number;
  openInvoiceTotal: number;
  openCardsCount: number;
  usedPercentage: number;
};

type SummaryItem = {
  label: string;
  value: string;
  helper: string;
  helperClassName?: string;
  icon: LucideIcon;
};

const percentageFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});

export function CardsSummary({ summary, loading = false }: CardsSummaryProps) {
  const { formatCurrency } = usePreferences();
  const limitTone = getLimitUsageTone(summary.usedPercentage);
  const openCardsLabel =
    summary.openCardsCount === 1
      ? 'Em 1 cartão'
      : `Em ${summary.openCardsCount} cartões`;

  const items: SummaryItem[] = [
    {
      label: 'Limite total',
      value: formatCurrency(summary.totalLimit),
      helper: `Disp.: ${formatCurrency(summary.availableLimit)}`,
      icon: WalletCards,
    },
    {
      label: 'Utilizado',
      value: formatCurrency(summary.usedLimit),
      helper: `${percentageFormatter.format(summary.usedPercentage)}% do limite`,
      helperClassName: limitTone.textClass,
      icon: PieChart,
    },
    {
      label: 'Fatura aberta',
      value: formatCurrency(summary.openInvoiceTotal),
      helper: openCardsLabel,
      icon: FileText,
    },
  ];

  return (
    <section className="space-y-2" aria-labelledby="cards-summary-title">
      <h2 id="cards-summary-title" className="text-[0.94rem] font-semibold leading-tight">
        Resumo geral
      </h2>

      <div className="grid grid-cols-3 overflow-hidden rounded-2xl border border-app-border bg-app-surface/75 shadow-lg shadow-black/15">
        {items.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="min-w-0 border-app-border p-2.5 first:border-l-0 [&:not(:first-child)]:border-l"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-surface text-neutral-text">
                <Icon aria-hidden="true" className="h-4 w-4" />
              </span>

              <p className="mt-2 text-[0.66rem] leading-3 text-app-muted">
                {item.label}
              </p>
              {loading ? (
                <>
                  <div className="mt-1.5 h-3.5 w-16 animate-pulse rounded-full bg-app-elevated" />
                  <div className="mt-1.5 h-2.5 w-14 animate-pulse rounded-full bg-app-elevated" />
                </>
              ) : (
                <>
                  <p className="currency-compact mt-1 block font-semibold leading-4 text-app-text">
                    {item.value}
                  </p>
                  <p
                    className={cn(
                      'mt-1 truncate text-[0.62rem] font-medium leading-3 text-app-muted',
                      item.helperClassName,
                    )}
                  >
                    {item.helper}
                  </p>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
