export type CategoryType = 'EXPENSE' | 'INCOME';

export type Category = {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  type: CategoryType;
  parentId?: string | null;
  transactionsCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateCategoryPayload = {
  name: string;
  icon?: string;
  color?: string;
  type: CategoryType;
  parentId?: string | null;
};

export type UpdateCategoryPayload = Partial<CreateCategoryPayload>;
