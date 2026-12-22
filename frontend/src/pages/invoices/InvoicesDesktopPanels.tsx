import {
  Check,
  ChevronsUpDown,
  Receipt,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type LabelProps,
} from 'recharts';

import { type InvoiceFilterOption } from '@/components/invoices/InvoiceFilters';
import { type InvoiceSummaryData } from '@/components/invoices/InvoiceSummaryCard';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { getLimitUsageTone } from '@/utils/semanticColors';
import { type InvoiceCategoryBreakdown } from './invoicesHelpers';

export type DesktopFilterConfig = {
  ariaLabel: string;
  emptyMessage: string;
  icon: LucideIcon;
  label: string;
  onChange: (value: string) => void;
  options: InvoiceFilterOption[];
  searchPlaceholder: string;
  value: string;
};

const percentageFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});

export function DesktopFilterCombobox({
  config,
}: {
  config: DesktopFilterConfig;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const Icon = config.icon;
  const disabled = config.options.every((option) => !option.id);
  const selectedOption = config.options.find(
    (option) => option.id === config.value,
  );

  return (
    <div className="min-w-0">
      <span className="mb-2 block text-xs font-medium text-app-muted">
        {config.label}
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-label={config.ariaLabel}
            disabled={disabled}
            className={cn(
              'flex h-11 w-full min-w-0 items-center rounded-xl border border-app-border bg-app-bg/45 px-3 text-left text-sm font-medium text-app-text transition-colors',
              'hover:bg-app-elevated/40 focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/20',
              'disabled:cursor-not-allowed disabled:opacity-60',
            )}
          >
            <Icon
              aria-hidden="true"
              className="mr-3 h-4 w-4 shrink-0 text-app-muted"
            />
            <span className="min-w-0 flex-1 truncate">
              {selectedOption?.label ?? 'Selecionar'}
            </span>
            <ChevronsUpDown
              aria-hidden="true"
              className="ml-3 h-4 w-4 shrink-0 text-app-muted"
            />
          </button>
        </PopoverTrigger>

        <PopoverContent className="p-0">
          <Command>
            <CommandInput placeholder={config.searchPlaceholder} />
            <CommandList id={listId}>
              <CommandEmpty>{config.emptyMessage}</CommandEmpty>
              <CommandGroup>
                {config.options.map((option) => {
                  const selected = option.id === config.value;

                  return (
                    <CommandItem
                      key={option.id || `${config.ariaLabel}-all`}
                      value={option.id || `${config.ariaLabel}-all`}
                      keywords={[option.label]}
                      onSelect={() => {
                        config.onChange(option.id);
                        setOpen(false);
                      }}
                    >
                      <Check
                        aria-hidden="true"
                        className={cn(
                          'mr-2 h-4 w-4 shrink-0 text-brand-400',
                          selected ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                      <span className="min-w-0 truncate">{option.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function InvoiceUsagePanel({
  invoice,
}: {
  invoice: InvoiceSummaryData;
}) {
  const { formatCurrency, formatDateLabel } = usePreferences();
  const hasLimit = invoice.limit > 0;
  const availableAmount = invoice.availableLimit;
  const exceeded = hasLimit && invoice.usedLimit > invoice.limit;
  const limitTone = getLimitUsageTone(exceeded ? 100 : invoice.usedPercentage);
  const visualUsedAmount = hasLimit
    ? Math.min(Math.max(invoice.usedLimit, 0), invoice.limit)
    : 0;
  const remainingAmount = hasLimit
    ? Math.max(invoice.limit - visualUsedAmount, 0)
    : 1;
  const chartData = hasLimit
    ? [
        {
          name: 'Utilizado',
          value: visualUsedAmount,
          color: limitTone.cssColor,
        },
        {
          name: 'Disponível',
          value: remainingAmount,
          color: 'rgb(var(--color-bg-elevated))',
        },
      ]
    : [
        {
          name: 'Limite não informado',
          value: 1,
          color: 'rgb(var(--color-bg-elevated))',
        },
      ];
  const usageLabel = hasLimit
    ? `${Math.max(invoice.usedPercentage, 0)}% utilizado`
    : 'Limite não informado';

  return (
    <article className="rounded-2xl border border-app-border bg-app-surface/60 p-5 shadow-lg shadow-black/15 xl:col-span-5 2xl:p-6">
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-lg shadow-black/20"
          style={{ backgroundColor: invoice.cardColor }}
          aria-hidden="true"
        >
          {invoice.cardLogo}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-app-text">
            {invoice.cardName}
          </h2>
          <p
            className={cn(
              'mt-1 text-xs font-medium',
              invoice.status === 'PAID'
                ? 'text-success-text'
                : 'text-neutral-text',
            )}
          >
            {invoice.status === 'PAID' ? 'Fatura paga' : 'Fatura aberta'}
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-3 2xl:mt-6 2xl:grid-cols-[minmax(0,1fr)_9.5rem] 2xl:gap-5">
        <div className="min-w-0">
          <p className="text-sm text-app-muted">Total da fatura</p>
          <strong className="currency-kpi mt-2 block font-bold text-app-text">
            {formatCurrency(invoice.total)}
          </strong>
          {invoice.status === 'PAID' ? (
            <p className="mt-2 text-xs font-medium text-success-text">
              Quitada integralmente
            </p>
          ) : invoice.paidAmount > 0 ? (
            <p className="currency-value mt-2 text-xs text-app-muted">
              Em aberto: {formatCurrency(invoice.openAmount)}
            </p>
          ) : null}
        </div>

        <div
          className="relative h-32 w-32 justify-self-end 2xl:h-36 2xl:w-36"
          role="img"
          aria-label={
            hasLimit
              ? `Uso do limite do cartão: ${usageLabel}`
              : 'Uso do limite do cartão: limite não informado'
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart accessibilityLayer>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius="68%"
                outerRadius="88%"
                startAngle={90}
                endAngle={-270}
                stroke="none"
                isAnimationActive
                animationDuration={240}
              >
                {chartData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <strong
              className={cn(
                'text-xl font-bold tabular-nums text-app-text 2xl:text-2xl',
                exceeded && 'text-danger-text',
              )}
            >
              {hasLimit ? `${Math.max(invoice.usedPercentage, 0)}%` : '-'}
            </strong>
            <span className="mt-0.5 text-[0.68rem] text-app-muted">
              {hasLimit ? 'utilizado' : 'sem limite'}
            </span>
          </div>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-app-border pt-5">
        <SummaryDetail
          label="Limite"
          value={hasLimit ? formatCurrency(invoice.limit) : 'Não informado'}
        />
        <SummaryDetail
          label={exceeded ? 'Limite excedido' : 'Disponível'}
          value={
            hasLimit
              ? formatCurrency(Math.abs(availableAmount))
              : 'Não informado'
          }
          danger={exceeded}
        />
        <SummaryDetail
          label="Vencimento"
          value={formatDateLabel(invoice.dueDate)}
        />
        <SummaryDetail
          label="Fechamento"
          value={formatDateLabel(invoice.closingDate)}
        />
      </dl>
    </article>
  );
}

function SummaryDetail({
  danger = false,
  label,
  value,
}: {
  danger?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-app-muted">{label}</dt>
      <dd
        className={cn(
          'currency-value mt-1 text-sm font-semibold text-app-text',
          danger && 'text-danger-text',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

export function CategoryBreakdownPanel({
  categories,
}: {
  categories: InvoiceCategoryBreakdown[];
}) {
  const { formatCurrency } = usePreferences();
  const chartHeight = Math.max(256, categories.length * 52);

  const renderCategoryLabel = ({
    height,
    index,
    width,
    x,
    y,
  }: LabelProps) => {
    const category = typeof index === 'number' ? categories[index] : undefined;

    if (!category || x == null || y == null || width == null || height == null) {
      return <g />;
    }

    const labelX = Number(x) + Number(width) + 10;
    const labelY = Number(y) + Number(height) / 2;

    return (
      <text
        x={labelX}
        y={labelY}
        dominantBaseline="middle"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        <tspan fill="rgb(var(--color-text-secondary))" fontSize={11}>
          {percentageFormatter.format(category.percentage)}%
        </tspan>
        <tspan
          dx={12}
          fill="rgb(var(--color-text-primary))"
          fontSize={11}
          fontWeight={600}
        >
          {formatCurrency(category.amount)}
        </tspan>
      </text>
    );
  };

  return (
    <article className="rounded-2xl border border-app-border bg-app-surface/60 p-6 shadow-lg shadow-black/15 xl:col-span-7">
      <div>
        <h2 className="text-base font-semibold text-app-text">
          Gastos por categoria
        </h2>
        <p className="mt-1 text-xs leading-5 text-app-muted">
          Participação de cada categoria no total da fatura
        </p>
      </div>

      {categories.length > 0 ? (
        <div className="mt-5">
          <div
            style={{ height: chartHeight }}
            role="img"
            aria-label="Gráfico horizontal de gastos por categoria"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                accessibilityLayer
                data={categories}
                layout="vertical"
                margin={{ top: 4, right: 164, bottom: 4, left: 0 }}
              >
                <XAxis type="number" hide domain={[0, 'dataMax']} />
                <YAxis
                  type="category"
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  width={132}
                  tick={{
                    fill: 'rgb(var(--color-text-secondary))',
                    fontSize: 12,
                  }}
                />
                <Tooltip
                  cursor={{ fill: 'rgb(var(--color-bg-elevated) / 0.35)' }}
                  contentStyle={{
                    background: 'rgb(var(--color-bg-secondary))',
                    border: '1px solid rgb(var(--color-border))',
                    borderRadius: 12,
                    color: 'rgb(var(--color-text-primary))',
                  }}
                  labelStyle={{ color: 'rgb(var(--color-text-primary))' }}
                  formatter={(value) => [
                    formatCurrency(Number(value)),
                    'Total',
                  ]}
                />
                <Bar
                  dataKey="amount"
                  maxBarSize={18}
                  radius={[0, 6, 6, 0]}
                  isAnimationActive
                  animationDuration={240}
                >
                  {categories.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                  <LabelList content={renderCategoryLabel} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <ul className="sr-only" aria-label="Valores por categoria">
            {categories.map((category) => (
              <li key={category.id}>
                {category.name}:{' '}
                {percentageFormatter.format(category.percentage)}%,{' '}
                {formatCurrency(category.amount)}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-5 flex min-h-64 items-center justify-center rounded-xl border border-dashed border-app-border bg-app-bg/25 px-6 text-center">
          <div>
            <Receipt
              aria-hidden="true"
              className="mx-auto h-6 w-6 text-app-muted"
            />
            <p className="mt-3 text-sm font-semibold text-app-text">
              Nenhum gasto para analisar
            </p>
            <p className="mt-1 text-xs leading-5 text-app-muted">
              A distribuição aparecerá quando a fatura tiver compras.
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
