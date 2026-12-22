import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { formatSignedBalance } from '@/utils/currency';
import { ArrowDown, ArrowUp, Wallet, type LucideIcon } from 'lucide-react';

export type TransactionsSummaryData = {
  income: number;
  expense: number;
  balance: number;
};

type TransactionsSummaryProps = {
  summary: TransactionsSummaryData;
  loading?: boolean;
};

type SummaryItem = {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: 'income' | 'expense' | 'balance';
};

export function TransactionsSummary({
  summary,
  loading = false,
}: TransactionsSummaryProps) {
  const { formatCurrency } = usePreferences();
  const items: SummaryItem[] = [
    {
      label: 'Entradas',
      value: summary.income,
      icon: ArrowUp,
      tone: 'income',
    },
    {
      label: 'Saídas',
      value: summary.expense,
      icon: ArrowDown,
      tone: 'expense',
    },
    {
      label: 'Saldo',
      value: summary.balance,
      icon: Wallet,
      tone: 'balance',
    },
  ];

  return (
    <section
      aria-label="Resumo de movimentações"
      className="grid grid-cols-3 overflow-hidden rounded-2xl border border-app-border bg-app-surface/75 shadow-lg shadow-black/15"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isExpense = item.tone === 'expense';
        const isNegativeBalance = item.tone === 'balance' && item.value < 0;
        const valueColor =
          isExpense || isNegativeBalance
            ? 'text-danger-text'
            : 'text-success-text';

        return (
          <div
            key={item.label}
            className="min-w-0 border-app-border p-2.5 first:border-l-0 [&:not(:first-child)]:border-l"
          >
            <span
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full',
                isExpense
                  ? 'bg-danger-surface text-danger-text'
                  : item.tone === 'income'
                    ? 'bg-success-surface text-success-text'
                    : 'bg-neutral-surface text-neutral-text',
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
            </span>

            <p className="mt-2 text-[0.66rem] leading-3 text-app-muted">
              {item.label}
            </p>
            {loading ? (
              <div className="mt-1.5 h-4 w-16 animate-pulse rounded-full bg-app-elevated" />
            ) : (
              <p
                className={cn(
                  'currency-compact mt-1 block font-semibold leading-4',
                  valueColor,
                )}
              >
                {item.tone === 'balance'
                  ? formatSignedBalance(item.value, formatCurrency)
                  : formatCurrency(Math.abs(item.value))}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
