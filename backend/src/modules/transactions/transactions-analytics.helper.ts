import { PaymentMethod, Prisma, TransactionType } from '@prisma/client';

import type { PrismaService } from '../../prisma/prisma.service';
import {
  calculatePercentage,
  decimalToRoundedNumber,
} from './transactions.mapper';
import type {
  MonthlyCategoryExpenseResponse,
  MonthlyExpensesByCategoryResponse,
  MonthlySubcategoryExpenseResponse,
} from './transactions.types';

type CategorySummaryPick = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
};

type SubcategoryGroupAccumulator = {
  id: string | null;
  name: string;
  color: string | null;
  icon: string | null;
  amount: Prisma.Decimal;
};

type CategoryGroupAccumulator = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  amount: Prisma.Decimal;
  subcategories: Map<string, SubcategoryGroupAccumulator>;
};

type GroupedCategoryExpenseRow = {
  category_id: string;
  subcategory_id: string | null;
  total_amount: Prisma.Decimal | string | number | null;
};

const NO_SUBCATEGORY_KEY = '__none__';
const NO_SUBCATEGORY_LABEL = 'Sem subcategoria';

export async function queryMonthlyExpensesByCategory(
  prismaService: PrismaService,
  userId: string,
  month: number,
  year: number,
): Promise<MonthlyExpensesByCategoryResponse> {
  const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
  const startOfNextMonth = new Date(Date.UTC(year, month, 1));

  const [nonCardGrouped, cardInstallmentsGrouped] = await Promise.all([
    prismaService.transaction.groupBy({
      by: ['categoryId', 'subcategoryId'],
      where: {
        userId,
        transactionType: TransactionType.EXPENSE,
        paymentMethod: {
          not: PaymentMethod.CREDIT_CARD,
        },
        purchaseDate: {
          gte: startOfMonth,
          lt: startOfNextMonth,
        },
      },
      _sum: {
        amount: true,
      },
    }),
    prismaService.$queryRaw<GroupedCategoryExpenseRow[]>(Prisma.sql`
      SELECT
        t.category_id,
        t.subcategory_id,
        SUM(i.amount) AS total_amount
      FROM installments i
      INNER JOIN transactions t ON t.id = i.transaction_id
      WHERE i.user_id = CAST(${userId} AS uuid)
        AND i.invoice_month = ${month}
        AND i.invoice_year = ${year}
        AND i.status <> 'CANCELED'::installment_status
        AND t.user_id = CAST(${userId} AS uuid)
        AND t.transaction_type = 'EXPENSE'::transaction_type
        AND t.payment_method = 'CREDIT_CARD'::payment_method
      GROUP BY t.category_id, t.subcategory_id
    `),
  ]);

  const categoryIdsToLoad = new Set<string>();
  for (const row of nonCardGrouped) {
    categoryIdsToLoad.add(row.categoryId);
    if (row.subcategoryId) {
      categoryIdsToLoad.add(row.subcategoryId);
    }
  }
  for (const row of cardInstallmentsGrouped) {
    categoryIdsToLoad.add(row.category_id);
    if (row.subcategory_id) {
      categoryIdsToLoad.add(row.subcategory_id);
    }
  }

  const categoriesList =
    categoryIdsToLoad.size > 0
      ? await prismaService.category.findMany({
          where: {
            userId,
            id: {
              in: Array.from(categoryIdsToLoad),
            },
          },
          select: {
            id: true,
            name: true,
            color: true,
            icon: true,
          },
        })
      : [];

  const categoryMap = new Map<string, CategorySummaryPick>(
    categoriesList.map((item) => [item.id, item]),
  );

  const categoryGroups = new Map<string, CategoryGroupAccumulator>();
  let totalDecimal = new Prisma.Decimal(0);

  const accumulateExpense = (
    amount: Prisma.Decimal,
    category: CategorySummaryPick,
    subcategory: CategorySummaryPick | null,
  ) => {
    if (amount.lte(0)) {
      return;
    }

    totalDecimal = totalDecimal.plus(amount);

    let categoryGroup = categoryGroups.get(category.id);
    if (!categoryGroup) {
      categoryGroup = {
        id: category.id,
        name: category.name,
        color: category.color,
        icon: category.icon,
        amount: new Prisma.Decimal(0),
        subcategories: new Map<string, SubcategoryGroupAccumulator>(),
      };
      categoryGroups.set(category.id, categoryGroup);
    }

    categoryGroup.amount = categoryGroup.amount.plus(amount);

    const subcategoryKey = subcategory?.id ?? NO_SUBCATEGORY_KEY;
    let subcategoryGroup = categoryGroup.subcategories.get(subcategoryKey);

    if (!subcategoryGroup) {
      subcategoryGroup = {
        id: subcategory?.id ?? null,
        name: subcategory?.name ?? NO_SUBCATEGORY_LABEL,
        color: subcategory?.color ?? null,
        icon: subcategory?.icon ?? null,
        amount: new Prisma.Decimal(0),
      };
      categoryGroup.subcategories.set(subcategoryKey, subcategoryGroup);
    }

    subcategoryGroup.amount = subcategoryGroup.amount.plus(amount);
  };

  for (const row of nonCardGrouped) {
    const category = categoryMap.get(row.categoryId);
    if (!category || !row._sum.amount) {
      continue;
    }
    const subcategory = row.subcategoryId
      ? (categoryMap.get(row.subcategoryId) ?? null)
      : null;
    accumulateExpense(row._sum.amount, category, subcategory);
  }

  for (const row of cardInstallmentsGrouped) {
    const category = categoryMap.get(row.category_id);
    if (
      !category ||
      row.total_amount === null ||
      row.total_amount === undefined
    ) {
      continue;
    }
    const amountDecimal =
      row.total_amount instanceof Prisma.Decimal
        ? row.total_amount
        : new Prisma.Decimal(row.total_amount);
    const subcategory = row.subcategory_id
      ? (categoryMap.get(row.subcategory_id) ?? null)
      : null;
    accumulateExpense(amountDecimal, category, subcategory);
  }

  const categories: MonthlyCategoryExpenseResponse[] = Array.from(
    categoryGroups.values(),
  )
    .sort((left, right) => {
      const diff = right.amount.comparedTo(left.amount);
      return diff !== 0 ? diff : left.name.localeCompare(right.name, 'pt-BR');
    })
    .map((categoryGroup) => {
      const subcategories: MonthlySubcategoryExpenseResponse[] = Array.from(
        categoryGroup.subcategories.values(),
      )
        .sort((left, right) => {
          const diff = right.amount.comparedTo(left.amount);
          if (diff !== 0) {
            return diff;
          }
          if (left.id === null && right.id !== null) {
            return 1;
          }
          if (left.id !== null && right.id === null) {
            return -1;
          }
          return left.name.localeCompare(right.name, 'pt-BR');
        })
        .map((subcategoryGroup) => ({
          id: subcategoryGroup.id,
          name: subcategoryGroup.name,
          color: subcategoryGroup.color,
          icon: subcategoryGroup.icon,
          amount: decimalToRoundedNumber(subcategoryGroup.amount),
          percentageOfCategory: calculatePercentage(
            subcategoryGroup.amount,
            categoryGroup.amount,
          ),
          percentageOfMonth: calculatePercentage(
            subcategoryGroup.amount,
            totalDecimal,
          ),
          categoryId: categoryGroup.id,
          categoryName: categoryGroup.name,
        }));

      return {
        id: categoryGroup.id,
        name: categoryGroup.name,
        color: categoryGroup.color,
        icon: categoryGroup.icon,
        amount: decimalToRoundedNumber(categoryGroup.amount),
        percentage: calculatePercentage(categoryGroup.amount, totalDecimal),
        subcategories,
      };
    });

  return {
    month,
    year,
    total: decimalToRoundedNumber(totalDecimal),
    categories,
  };
}
