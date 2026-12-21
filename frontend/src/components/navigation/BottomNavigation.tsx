import {
  CreditCard,
  Home,
  LayoutGrid,
  Plus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import {
  CardFormSheet,
  type CardFormValues,
} from '@/components/sheets/CardFormSheet';
import {
  CategoryFormSheet,
  type CategoryFormValues,
} from '@/components/sheets/CategoryFormSheet';
import { QuickCreateSheet } from '@/components/sheets/QuickCreateSheet';
import {
  useCategoriesQuery,
  useCreateCategoryMutation,
} from '@/hooks/useCategoriesQuery';
import { useCreateCreditCardMutation } from '@/hooks/useCreditCardsQuery';
import { cn } from '@/lib/utils';
import { type CreateCategoryPayload } from '@/types/category';
import { type CreateCreditCardPayload } from '@/types/credit-card';
import { getApiErrorMessage } from '@/utils/apiError';

type BottomNavConfig = {
  label: string;
  to: string;
  icon: LucideIcon;
  matches: (pathname: string) => boolean;
};

const navigationItems: BottomNavConfig[] = [
  {
    label: 'Início',
    to: '/',
    icon: Home,
    matches: (pathname) => pathname === '/',
  },
  {
    label: 'Extrato',
    to: '/transactions',
    icon: Wallet,
    matches: (pathname) =>
      pathname === '/transactions' ||
      /^\/transactions\/[^/]+\/edit$/.test(pathname),
  },
  {
    label: 'Cartões',
    to: '/credit-cards',
    icon: CreditCard,
    matches: (pathname) =>
      pathname === '/credit-cards' || pathname === '/invoices',
  },
  {
    label: 'Mais',
    to: '/settings',
    icon: LayoutGrid,
    matches: (pathname) =>
      pathname === '/settings' ||
      pathname.startsWith('/settings/') ||
      pathname === '/categories' ||
      pathname === '/recurring',
  },
];

const defaultCardColor = '#22c55e';
const defaultCategoryColor = '#22c55e';
const defaultCategoryIcon = 'utensils';

const apiIconByFormIcon: Record<string, string> = {
  BookOpen: 'book-open',
  Car: 'car',
  DollarSign: 'dollar-sign',
  Gift: 'gift',
  GraduationCap: 'graduation-cap',
  Heart: 'heart',
  Home: 'home',
  Plane: 'plane',
  ShoppingBag: 'shopping-bag',
  Utensils: 'utensils',
  User: 'user',
};

function parseMoneyValue(value: string) {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return 0;
  }

  if (/^\d+(?:\.\d+)?$/.test(trimmedValue)) {
    return Number.parseFloat(trimmedValue);
  }

  const digits = trimmedValue.replace(/\D/g, '');

  return digits ? Number.parseInt(digits, 10) / 100 : 0;
}

function parseDay(value: string, label: string) {
  const day = Number.parseInt(value, 10);

  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new Error(`${label} deve ser um número entre 1 e 31.`);
  }

  return day;
}

function buildCreditCardPayload(values: CardFormValues): CreateCreditCardPayload {
  const name = values.name.trim();

  if (name.length < 2) {
    throw new Error('Informe o nome do cartão.');
  }

  const limitAmount = parseMoneyValue(values.limit);

  if (!Number.isFinite(limitAmount) || limitAmount <= 0) {
    throw new Error('Informe um limite válido para o cartão.');
  }

  return {
    name,
    limitAmount,
    closingDay: parseDay(values.closingDay, 'Data de fechamento'),
    dueDay: parseDay(values.dueDay, 'Data de vencimento'),
    color: values.color || defaultCardColor,
    isActive: true,
  };
}

function buildCategoryPayload(
  values: CategoryFormValues,
): CreateCategoryPayload {
  const name = values.name.trim();

  if (name.length < 2) {
    throw new Error('Informe o nome da categoria.');
  }

  return {
    name,
    icon: apiIconByFormIcon[values.icon] ?? (values.icon || defaultCategoryIcon),
    color: values.color || defaultCategoryColor,
    type: values.type === 'income' ? 'INCOME' : 'EXPENSE',
    parentId: values.parentId?.trim() || null,
  };
}

export function BottomNavigation() {
  const navigate = useNavigate();
  const location = useLocation();
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [cardSheetOpen, setCardSheetOpen] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [cardSubmitError, setCardSubmitError] = useState<string | null>(null);
  const [categorySubmitError, setCategorySubmitError] = useState<string | null>(
    null,
  );
  const categoriesQuery = useCategoriesQuery();
  const createCardMutation = useCreateCreditCardMutation();
  const createCategoryMutation = useCreateCategoryMutation();
  const isNewPurchaseRoute = location.pathname === '/transactions/new';

  const parentCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((category) => !category.parentId),
    [categoriesQuery.data],
  );

  async function handleCardSubmit(values: CardFormValues) {
    setCardSubmitError(null);

    try {
      await createCardMutation.mutateAsync(buildCreditCardPayload(values));
      setCardSheetOpen(false);
      navigate('/credit-cards');
    } catch (error) {
      setCardSubmitError(getApiErrorMessage(error));
    }
  }

  async function handleCategorySubmit(values: CategoryFormValues) {
    setCategorySubmitError(null);

    try {
      await createCategoryMutation.mutateAsync(buildCategoryPayload(values));
      setCategorySheetOpen(false);
      navigate('/categories');
    } catch (error) {
      setCategorySubmitError(getApiErrorMessage(error));
    }
  }

  return (
    <>
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 h-[64px] w-[calc(100%-1.75rem)] max-w-[364px] -translate-x-1/2 rounded-full border border-nav-border/15 bg-nav-surface/85 p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.14),0_2px_8px_rgba(15,23,42,0.08)] backdrop-blur-2xl backdrop-saturate-150 dark:border-nav-border/[0.18] dark:bg-nav-surface/70 dark:shadow-[inset_0_1px_1px_0_rgba(255,255,255,0.18),0_12px_36px_rgba(0,0,0,0.55),0_2px_8px_rgba(0,0,0,0.25)] lg:hidden"
      >
        <div className="grid h-full w-full grid-cols-5 items-center gap-1">
          {navigationItems.slice(0, 2).map((item) => (
            <BottomNavigationItem
              key={item.to}
              label={item.label}
              to={item.to}
              icon={item.icon}
              active={item.matches(location.pathname)}
            />
          ))}

          <div className="flex h-full items-center justify-center">
            <button
              type="button"
              onClick={() => setQuickCreateOpen(true)}
              aria-current={isNewPurchaseRoute ? 'page' : undefined}
              className="group relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-300 via-brand-500 to-brand-600 text-slate-950 shadow-[0_2px_14px_rgba(34,197,94,0.45)] transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              aria-label="Novo lançamento ou cadastro rápido"
            >
              <Plus aria-hidden="true" className="h-5 w-5 stroke-[2.5] transition-transform duration-200 group-hover:rotate-90" />
            </button>
          </div>

          {navigationItems.slice(2).map((item) => (
            <BottomNavigationItem
              key={item.to}
              label={item.label}
              to={item.to}
              icon={item.icon}
              active={item.matches(location.pathname)}
            />
          ))}
        </div>
      </nav>

      <QuickCreateSheet
        open={quickCreateOpen}
        onOpenChange={setQuickCreateOpen}
        onNewPurchase={() => navigate('/transactions/new')}
        onNewRecurring={() =>
          navigate('/transactions/new', {
            state: { initialPaymentMode: 'recurring' },
          })
        }
        onAddCard={() => setCardSheetOpen(true)}
        onAddCategory={() => setCategorySheetOpen(true)}
      />

      <CardFormSheet
        open={cardSheetOpen}
        onOpenChange={(open) => {
          setCardSheetOpen(open);
          setCardSubmitError(null);
        }}
        mode="create"
        closeOnSubmit={false}
        submitting={createCardMutation.isPending}
        submitError={cardSubmitError}
        onSubmit={handleCardSubmit}
      />

      <CategoryFormSheet
        open={categorySheetOpen}
        onOpenChange={(open) => {
          setCategorySheetOpen(open);
          setCategorySubmitError(null);
        }}
        mode="create"
        parentCategories={parentCategories}
        closeOnSubmit={false}
        submitting={createCategoryMutation.isPending}
        submitError={categorySubmitError}
        onSubmit={handleCategorySubmit}
      />
    </>
  );
}

type BottomNavigationItemProps = {
  label: string;
  to: string;
  icon: LucideIcon;
  active: boolean;
};

function BottomNavigationItem({
  label,
  to,
  icon: Icon,
  active,
}: BottomNavigationItemProps) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex h-full min-h-[44px] flex-col items-center justify-center rounded-full px-1 py-1 transition-all duration-200 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
        active
          ? 'bg-accent-surface text-accent-text shadow-sm dark:bg-white/[0.14] dark:text-brand-400 dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.14)]'
          : 'text-app-muted hover:bg-app-elevated/80 hover:text-app-text dark:hover:bg-white/[0.06] active:scale-95',
      )}
    >
      <Icon aria-hidden="true" className="h-5 w-5 transition-transform duration-200 group-hover:scale-105" />
      <span className="mt-1 max-w-full truncate text-[0.625rem] font-medium leading-none">{label}</span>
    </Link>
  );
}
