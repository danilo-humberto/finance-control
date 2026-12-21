import {
  type DashboardMonthlyCategoryExpense,
  type DashboardMonthlyCategoryExpenses,
  type DashboardMonthlySubcategoryExpense,
} from '@/types/dashboard';

export const ALL_CATEGORIES_FILTER = '__all__';
export const ALL_SUBCATEGORIES_FILTER = '__all__';
export const GROUP_BY_SUBCATEGORIES_FILTER = '__group_subcategories__';
export const NO_SUBCATEGORY_FILTER = '__none__';
export const DEFAULT_CHART_BAR_COLOR = '#31d667';
export const FALLBACK_CATEGORY_COLORS = [
  '#3b82f6',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#06b6d4',
  '#22c55e',
] as const;

export function getFallbackCategoryColor(index: number) {
  return FALLBACK_CATEGORY_COLORS[index % FALLBACK_CATEGORY_COLORS.length];
}

const MONTH_NAMES_PT_BR = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export type MonthlyChartMode =
  | 'categories'
  | 'category-subcategories'
  | 'all-subcategories'
  | 'single-subcategory';

export type MonthlyChartBarItem = {
  key: string;
  name: string;
  fullName: string;
  amount: number;
  percentage: number;
  percentageOfMonth: number;
  percentageOfCategory?: number;
  color: string;
  categoryId: string;
  categoryName: string;
  clickableCategoryId?: string;
};

export type SubcategorySelectOption = {
  value: string;
  label: string;
};

export type SubcategorySelectGroup = {
  categoryId: string;
  categoryName: string;
  options: SubcategorySelectOption[];
};

export type MonthlyCategoryChartState = {
  mode: MonthlyChartMode;
  effectiveCategoryId: string;
  effectiveSubcategoryFilter: string;
  selectedCategory: DashboardMonthlyCategoryExpense | null;
  bars: MonthlyChartBarItem[];
  displayedTotal: number;
  monthTotal: number;
  hasActiveFilter: boolean;
  subcategoryGroups: SubcategorySelectGroup[];
};

export function getSubcategoryFilterValue(
  categoryId: string,
  subcategoryId: string | null,
) {
  return subcategoryId ?? `${NO_SUBCATEGORY_FILTER}:${categoryId}`;
}

export function formatMonthYearLabel(month: number, year: number) {
  const monthName = MONTH_NAMES_PT_BR[month - 1] ?? `Mês ${month}`;
  return `${monthName} de ${year}`;
}

function truncateLabel(value: string, maxLength = 24) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

function toSubcategoryBarItem(
  subcategory: DashboardMonthlySubcategoryExpense,
  parentCategory: DashboardMonthlyCategoryExpense,
  options: {
    useMonthPercentage: boolean;
    disambiguateNoSubcategory: boolean;
  },
): MonthlyChartBarItem {
  const fullName =
    options.disambiguateNoSubcategory && subcategory.id === null
      ? `${subcategory.name} (${parentCategory.name})`
      : subcategory.name;

  return {
    key: `${parentCategory.id}:${subcategory.id ?? NO_SUBCATEGORY_FILTER}`,
    name: truncateLabel(fullName),
    fullName,
    amount: subcategory.amount,
    percentage: options.useMonthPercentage
      ? subcategory.percentageOfMonth
      : subcategory.percentageOfCategory,
    percentageOfMonth: subcategory.percentageOfMonth,
    percentageOfCategory: subcategory.percentageOfCategory,
    color:
      subcategory.color || parentCategory.color || DEFAULT_CHART_BAR_COLOR,
    categoryId: parentCategory.id,
    categoryName: parentCategory.name,
  };
}

export function buildMonthlyCategoryChartState(
  data: DashboardMonthlyCategoryExpenses | null,
  selectedCategoryId: string,
  selectedSubcategoryFilter: string,
): MonthlyCategoryChartState {
  const categories = data?.categories ?? [];
  const monthTotal = data?.total ?? 0;

  const selectedCategory =
    selectedCategoryId !== ALL_CATEGORIES_FILTER
      ? categories.find((category) => category.id === selectedCategoryId) ?? null
      : null;

  const effectiveCategoryId = selectedCategory
    ? selectedCategory.id
    : ALL_CATEGORIES_FILTER;

  const categoriesForSubcategoryOptions = selectedCategory
    ? [selectedCategory]
    : categories;

  const subcategoryGroups: SubcategorySelectGroup[] =
    categoriesForSubcategoryOptions
      .filter((category) => category.subcategories.length > 0)
      .map((category) => ({
        categoryId: category.id,
        categoryName: category.name,
        options: category.subcategories.map((subcategory) => ({
          value: getSubcategoryFilterValue(category.id, subcategory.id),
          label: subcategory.name,
        })),
      }));

  const availableSubcategoryValues = new Set(
    subcategoryGroups.flatMap((group) =>
      group.options.map((option) => option.value),
    ),
  );

  let effectiveSubcategoryFilter = selectedSubcategoryFilter;
  if (
    effectiveSubcategoryFilter !== ALL_SUBCATEGORIES_FILTER &&
    effectiveSubcategoryFilter !== GROUP_BY_SUBCATEGORIES_FILTER &&
    !availableSubcategoryValues.has(effectiveSubcategoryFilter)
  ) {
    effectiveSubcategoryFilter = ALL_SUBCATEGORIES_FILTER;
  }

  // Case 4: Specific subcategory selected
  if (
    effectiveSubcategoryFilter !== ALL_SUBCATEGORIES_FILTER &&
    effectiveSubcategoryFilter !== GROUP_BY_SUBCATEGORIES_FILTER
  ) {
    for (const category of categoriesForSubcategoryOptions) {
      const match = category.subcategories.find(
        (subcategory) =>
          getSubcategoryFilterValue(category.id, subcategory.id) ===
          effectiveSubcategoryFilter,
      );

      if (match) {
        const bar = toSubcategoryBarItem(match, category, {
          useMonthPercentage: !selectedCategory,
          disambiguateNoSubcategory: false,
        });

        return {
          mode: 'single-subcategory',
          effectiveCategoryId,
          effectiveSubcategoryFilter,
          selectedCategory,
          bars: [bar],
          displayedTotal: match.amount,
          monthTotal,
          hasActiveFilter: true,
          subcategoryGroups,
        };
      }
    }
  }

  // Case 2: Specific category selected + all its subcategories
  if (selectedCategory) {
    const bars = selectedCategory.subcategories.map((subcategory) =>
      toSubcategoryBarItem(subcategory, selectedCategory, {
        useMonthPercentage: false,
        disambiguateNoSubcategory: false,
      }),
    );

    return {
      mode: 'category-subcategories',
      effectiveCategoryId,
      effectiveSubcategoryFilter,
      selectedCategory,
      bars,
      displayedTotal: selectedCategory.amount,
      monthTotal,
      hasActiveFilter: true,
      subcategoryGroups,
    };
  }

  // Case 3: All categories + view grouped by all subcategories
  if (effectiveSubcategoryFilter === GROUP_BY_SUBCATEGORIES_FILTER) {
    const bars = categories
      .flatMap((category) =>
        category.subcategories.map((subcategory) =>
          toSubcategoryBarItem(subcategory, category, {
            useMonthPercentage: true,
            disambiguateNoSubcategory: true,
          }),
        ),
      )
      .sort((left, right) => {
        const diff = right.amount - left.amount;
        return diff !== 0
          ? diff
          : left.fullName.localeCompare(right.fullName, 'pt-BR');
      });

    return {
      mode: 'all-subcategories',
      effectiveCategoryId,
      effectiveSubcategoryFilter,
      selectedCategory: null,
      bars,
      displayedTotal: monthTotal,
      monthTotal,
      hasActiveFilter: true,
      subcategoryGroups,
    };
  }

  // Case 1: Default view — all parent categories in the month
  const bars: MonthlyChartBarItem[] = categories.map((category, index) => ({
    key: category.id,
    name: truncateLabel(category.name),
    fullName: category.name,
    amount: category.amount,
    percentage: category.percentage,
    percentageOfMonth: category.percentage,
    color: category.color || getFallbackCategoryColor(index),
    categoryId: category.id,
    categoryName: category.name,
    clickableCategoryId: category.id,
  }));

  return {
    mode: 'categories',
    effectiveCategoryId,
    effectiveSubcategoryFilter,
    selectedCategory: null,
    bars,
    displayedTotal: monthTotal,
    monthTotal,
    hasActiveFilter: false,
    subcategoryGroups,
  };
}
