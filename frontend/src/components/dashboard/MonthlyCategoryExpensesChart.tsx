import { ArrowLeft, LoaderCircle, PieChart, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type LabelProps,
} from 'recharts';

import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/RadixSelect';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { type DashboardMonthlyCategoryExpenses } from '@/types/dashboard';
import {
  ALL_CATEGORIES_FILTER,
  ALL_SUBCATEGORIES_FILTER,
  buildMonthlyCategoryChartState,
  formatMonthYearLabel,
  GROUP_BY_SUBCATEGORIES_FILTER,
  type MonthlyChartBarItem,
} from '@/utils/monthlyCategoryChart';

type MonthlyCategoryExpensesChartProps = {
  currentMonthYear: {
    month: number;
    year: number;
  };
  data: DashboardMonthlyCategoryExpenses | null;
  error: string | null;
  loading: boolean;
  onRetry: () => void;
};

const percentageFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});

export function MonthlyCategoryExpensesChart({
  currentMonthYear,
  data,
  error,
  loading,
  onRetry,
}: MonthlyCategoryExpensesChartProps) {
  const { formatCurrency } = usePreferences();
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    ALL_CATEGORIES_FILTER,
  );
  const [selectedSubcategoryFilter, setSelectedSubcategoryFilter] = useState(
    ALL_SUBCATEGORIES_FILTER,
  );

  const chartState = useMemo(
    () =>
      buildMonthlyCategoryChartState(
        data,
        selectedCategoryId,
        selectedSubcategoryFilter,
      ),
    [data, selectedCategoryId, selectedSubcategoryFilter],
  );

  const month = data?.month ?? currentMonthYear.month;
  const year = data?.year ?? currentMonthYear.year;
  const monthLabel = formatMonthYearLabel(month, year);
  const categories = data?.categories ?? [];
  const hasExpenses = categories.length > 0 && chartState.monthTotal > 0;
  const chartHeight = Math.max(220, chartState.bars.length * 46);
  const isCategoryClickable = chartState.mode === 'categories';

  function handleCategoryChange(nextCategoryId: string) {
    setSelectedCategoryId(nextCategoryId);
    setSelectedSubcategoryFilter(ALL_SUBCATEGORIES_FILTER);
  }

  function handleResetFilters() {
    setSelectedCategoryId(ALL_CATEGORIES_FILTER);
    setSelectedSubcategoryFilter(ALL_SUBCATEGORIES_FILTER);
  }

  function handleBarSelect(index?: number) {
    if (!isCategoryClickable || typeof index !== 'number') {
      return;
    }

    const clickedBar = chartState.bars[index];
    if (!clickedBar?.clickableCategoryId) {
      return;
    }

    handleCategoryChange(clickedBar.clickableCategoryId);
  }

  const renderBarLabel = ({
    height,
    index,
    width,
    x,
    y,
  }: LabelProps) => {
    const item =
      typeof index === 'number' ? chartState.bars[index] : undefined;

    if (!item || x == null || y == null || width == null || height == null) {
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
          {percentageFormatter.format(item.percentage)}%
        </tspan>
        <tspan
          dx={12}
          fill="rgb(var(--color-text-primary))"
          fontSize={11}
          fontWeight={600}
        >
          {formatCurrency(item.amount)}
        </tspan>
      </text>
    );
  };

  let subtitle = `${monthLabel} · Total do mês: ${formatCurrency(chartState.monthTotal)}`;
  if (
    chartState.mode === 'category-subcategories' &&
    chartState.selectedCategory
  ) {
    subtitle = `${monthLabel} · ${chartState.selectedCategory.name}: ${formatCurrency(chartState.displayedTotal)} (${percentageFormatter.format(chartState.selectedCategory.percentage)}% do mês)`;
  } else if (chartState.mode === 'all-subcategories') {
    subtitle = `${monthLabel} · Visão por subcategorias (${formatCurrency(chartState.monthTotal)})`;
  } else if (
    chartState.mode === 'single-subcategory' &&
    chartState.bars[0]
  ) {
    const activeBar = chartState.bars[0];
    subtitle = `${monthLabel} · ${activeBar.categoryName} › ${activeBar.fullName}: ${formatCurrency(activeBar.amount)} (${percentageFormatter.format(activeBar.percentageOfMonth)}% do mês)`;
  }

  return (
    <section
      className="rounded-2xl border border-app-border bg-app-surface/75 p-4 shadow-lg shadow-black/15"
      aria-labelledby="dashboard-desktop-category-chart-title"
    >
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {chartState.selectedCategory ? (
              <button
                type="button"
                onClick={handleResetFilters}
                aria-label="Voltar para todas as categorias"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-app-border bg-app-bg/50 px-2 text-xs font-medium text-app-muted transition-colors hover:bg-app-elevated hover:text-app-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                Voltar
              </button>
            ) : null}
            <h2
              id="dashboard-desktop-category-chart-title"
              className="text-base font-semibold text-app-text"
            >
              Gastos por categoria no mês
            </h2>
          </div>

          <p className="mt-1 text-xs leading-5 text-app-muted">
            {loading
              ? `${monthLabel} · Carregando distribuição do mês...`
              : error
                ? `${monthLabel} · Não foi possível carregar a distribuição.`
                : hasExpenses
                  ? subtitle
                  : `${monthLabel} · Sem despesas registradas neste período`}
          </p>
        </div>

        {!loading && !error && hasExpenses ? (
          <div className="flex w-full items-center gap-2">
            <div className="min-w-0 flex-1">
              <Select
                value={chartState.effectiveCategoryId}
                onValueChange={handleCategoryChange}
              >
                <SelectTrigger
                  aria-label="Filtrar gráfico por categoria"
                  className="[&>span]:truncate"
                >
                  <SelectValue placeholder="Categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_CATEGORIES_FILTER}>
                    Todas as categorias
                  </SelectItem>
                  <SelectSeparator />
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 flex-1">
              <Select
                value={chartState.effectiveSubcategoryFilter}
                onValueChange={setSelectedSubcategoryFilter}
              >
                <SelectTrigger
                  aria-label="Filtrar gráfico por subcategoria"
                  className="[&>span]:truncate"
                >
                  <SelectValue placeholder="Subcategoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_SUBCATEGORIES_FILTER}>
                    {chartState.selectedCategory
                      ? 'Todas as subcategorias da categoria'
                      : 'Visão por categorias'}
                  </SelectItem>
                  {!chartState.selectedCategory ? (
                    <SelectItem value={GROUP_BY_SUBCATEGORIES_FILTER}>
                      Todas as subcategorias (ranking)
                    </SelectItem>
                  ) : null}

                  {chartState.subcategoryGroups.length > 0 ? (
                    <>
                      <SelectSeparator />
                      {chartState.subcategoryGroups.map((group) => (
                        <SelectGroup key={group.categoryId}>
                          {!chartState.selectedCategory ? (
                            <SelectLabel>{group.categoryName}</SelectLabel>
                          ) : null}
                          {group.options.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      ))}
                    </>
                  ) : null}
                </SelectContent>
              </Select>
            </div>

            {chartState.hasActiveFilter ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                leftIcon={<RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />}
                className="h-10 shrink-0 rounded-xl border border-app-border/70 px-3 text-xs"
              >
                Limpar
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        {loading ? (
          <ChartLoadingSkeleton />
        ) : error ? (
          <div className="rounded-xl border border-app-border bg-app-bg/25">
            <EmptyState
              icon={<LoaderCircle aria-hidden="true" className="h-5 w-5" />}
              title="Não foi possível carregar os gastos por categoria"
              description={error}
              action={
                <Button type="button" size="sm" onClick={onRetry}>
                  Tentar novamente
                </Button>
              }
            />
          </div>
        ) : hasExpenses && chartState.bars.length > 0 ? (
          <div>
            {isCategoryClickable ? (
              <p className="mb-2 text-[0.72rem] text-app-muted">
                Clique em uma barra para detalhar as subcategorias da categoria.
              </p>
            ) : null}

            <div
              style={{ height: chartHeight }}
              role="img"
              aria-label="Gráfico horizontal de gastos por categoria no mês"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  accessibilityLayer
                  data={chartState.bars}
                  layout="vertical"
                  margin={{ top: 4, right: 168, bottom: 4, left: 4 }}
                >
                  <XAxis type="number" hide domain={[0, 'dataMax']} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    width={160}
                    tick={{
                      fill: 'rgb(var(--color-text-secondary))',
                      fontSize: 12,
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgb(var(--color-bg-elevated) / 0.35)' }}
                    content={
                      <MonthlyExpensesTooltip
                        formatCurrency={formatCurrency}
                        mode={chartState.mode}
                      />
                    }
                  />
                  <Bar
                    dataKey="amount"
                    maxBarSize={20}
                    radius={[0, 6, 6, 0]}
                    isAnimationActive
                    animationDuration={240}
                    className={cn(isCategoryClickable && 'cursor-pointer')}
                    onClick={(_barData, index) => handleBarSelect(index)}
                  >
                    {chartState.bars.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                    <LabelList content={renderBarLabel} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <ul className="sr-only" aria-label="Valores de gastos no mês">
              {chartState.bars.map((bar) => (
                <li key={bar.key}>
                  {bar.fullName} ({bar.categoryName}):{' '}
                  {percentageFormatter.format(bar.percentage)}%,{' '}
                  {formatCurrency(bar.amount)}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-app-border bg-app-bg/25 px-6 text-center">
            <div>
              <PieChart
                aria-hidden="true"
                className="mx-auto h-6 w-6 text-app-muted"
              />
              <p className="mt-3 text-sm font-semibold text-app-text">
                Nenhum gasto registrado neste mês
              </p>
              <p className="mt-1 text-xs leading-5 text-app-muted">
                As despesas em conta, Pix, débito e parcelas de cartão do mês
                aparecerão aqui por categoria e subcategoria.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function MonthlyExpensesTooltip({
  active,
  formatCurrency,
  mode,
  payload,
}: {
  active?: boolean;
  formatCurrency: (value: number) => string;
  mode: string;
  payload?: Array<{ payload?: MonthlyChartBarItem }>;
}) {
  const item = payload?.[0]?.payload;

  if (!active || !item) {
    return null;
  }

  const showCategoryContext =
    mode !== 'categories' && item.fullName !== item.categoryName;

  return (
    <div className="rounded-xl border border-app-border bg-app-surface px-3 py-2.5 text-xs shadow-xl shadow-black/25">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <p className="font-semibold text-app-text">{item.fullName}</p>
      </div>
      {showCategoryContext ? (
        <p className="mt-0.5 text-[0.7rem] text-app-muted">
          Categoria: {item.categoryName}
        </p>
      ) : null}
      <p className="mt-2 font-semibold text-app-text">
        {formatCurrency(item.amount)}
      </p>
      <p className="mt-0.5 text-app-muted">
        {percentageFormatter.format(item.percentageOfMonth)}% do total do mês
      </p>
      {typeof item.percentageOfCategory === 'number' ? (
        <p className="text-app-muted">
          {percentageFormatter.format(item.percentageOfCategory)}% da categoria
        </p>
      ) : null}
    </div>
  );
}

function ChartLoadingSkeleton() {
  return (
    <div
      className="space-y-4 py-2"
      aria-label="Carregando gráfico de gastos por categoria"
    >
      {[84, 62, 48, 30].map((widthPercent) => (
        <div key={widthPercent} className="flex items-center gap-4">
          <div className="h-3 w-24 shrink-0 animate-pulse rounded-full bg-app-elevated" />
          <div
            className="h-5 animate-pulse rounded-r-md bg-app-elevated"
            style={{ width: `${widthPercent}%` }}
          />
        </div>
      ))}
    </div>
  );
}
