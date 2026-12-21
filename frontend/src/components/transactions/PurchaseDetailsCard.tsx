import { Label } from '@/components/ui/Label';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import {
  type PaymentMethod,
  type TransactionType,
} from '@/types/transaction';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Car,
  CircleDollarSign,
  CreditCard,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Plane,
  ShoppingBag,
  Tag,
  User,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { type ReactNode } from 'react';

import { PurchaseDesktopSelect } from './PurchaseDesktopSelect';

export type PurchaseCardOption = {
  id: string;
  name: string;
  logo: string;
  color: string;
};

export type PurchaseCategoryOption = {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
};

export type PurchaseInvoiceOption = {
  id: string;
  label: string;
  detail: string;
  month: number;
  year: number;
};

type PurchaseDetailsCardProps = {
  cards: PurchaseCardOption[];
  categories: PurchaseCategoryOption[];
  compact?: boolean;
  subcategories?: PurchaseCategoryOption[];
  invoices: PurchaseInvoiceOption[];
  paymentMethod: PaymentMethod;
  transactionType: TransactionType;
  selectedCardId: string;
  selectedCategoryId: string;
  selectedSubcategoryId?: string;
  selectedInvoiceId: string;
  loadingCards: boolean;
  loadingCategories: boolean;
  errorCards: string | null;
  errorCategories: string | null;
  isRecurring?: boolean;
  onCardChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onPaymentMethodChange: (value: PaymentMethod) => void;
  onSubcategoryChange?: (value: string) => void;
  onInvoiceChange: (value: string) => void;
  onTransactionTypeChange: (value: TransactionType) => void;
};

type SelectOption = {
  id: string;
  label: string;
  detail?: string;
};

const defaultColor = '#22c55e';

const iconByName: Record<string, LucideIcon> = {
  'book-open': BookOpen,
  bookopen: BookOpen,
  car: Car,
  'dollar-sign': CircleDollarSign,
  dollarsign: CircleDollarSign,
  gift: Gift,
  'graduation-cap': GraduationCap,
  graduationcap: GraduationCap,
  heart: Heart,
  home: Home,
  plane: Plane,
  'shopping-bag': ShoppingBag,
  shoppingbag: ShoppingBag,
  tag: Tag,
  user: User,
  utensils: Utensils,
};

export function PurchaseDetailsCard({
  cards,
  categories,
  compact = false,
  subcategories,
  invoices,
  paymentMethod,
  transactionType,
  selectedCardId,
  selectedCategoryId,
  selectedSubcategoryId,
  selectedInvoiceId,
  loadingCards,
  loadingCategories,
  errorCards,
  errorCategories,
  isRecurring = false,
  onCardChange,
  onCategoryChange,
  onPaymentMethodChange,
  onSubcategoryChange,
  onInvoiceChange,
  onTransactionTypeChange,
}: PurchaseDetailsCardProps) {
  const { formatDateLabel } = usePreferences();
  const isCreditCard = paymentMethod === 'CREDIT_CARD';
  const paymentMethodOptions: SelectOption[] =
    transactionType === 'INCOME'
      ? [
          { id: 'PIX', label: 'Pix' },
          { id: 'DEBIT', label: 'Débito / Conta' },
          { id: 'CASH', label: 'Dinheiro' },
          { id: 'OTHER', label: 'Outro' },
        ]
      : [
          { id: 'CREDIT_CARD', label: 'Cartão de crédito' },
          { id: 'PIX', label: 'Pix' },
          { id: 'DEBIT', label: 'Débito' },
          { id: 'CASH', label: 'Dinheiro' },
          { id: 'OTHER', label: 'Outro' },
        ];
  const selectedCard = cards.find((card) => card.id === selectedCardId);
  const selectedCategory = categories.find(
    (category) => category.id === selectedCategoryId,
  );
  const selectedSubcategory = subcategories?.find(
    (sub) => sub.id === selectedSubcategoryId,
  );
  const selectedInvoice = invoices.find(
    (invoice) => invoice.id === selectedInvoiceId,
  );
  const CategoryIcon = getCategoryIcon(selectedCategory?.icon);

  const hasSubcategories = Boolean(subcategories && subcategories.length > 0);

  return (
    <section className="space-y-1.5" aria-labelledby="purchase-details-title">
      <h2
        id="purchase-details-title"
        className="text-[0.94rem] font-semibold leading-tight"
      >
        Detalhes
      </h2>

      <div
        className={cn(
          'rounded-2xl border border-app-border bg-app-surface/75 p-2.5 shadow-lg shadow-black/15',
          compact ? 'space-y-2' : 'space-y-2.5',
        )}
      >
        <div className="space-y-1.5">
          <Label className="block text-[0.72rem] font-medium leading-none text-app-muted">
            Tipo de lançamento
          </Label>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-app-border bg-app-bg/35 p-1">
            <button
              type="button"
              onClick={() => onTransactionTypeChange('EXPENSE')}
              className={cn(
                'flex h-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                transactionType === 'EXPENSE'
                  ? 'border-danger-border bg-danger-surface text-danger-text'
                  : 'border-transparent text-app-muted hover:text-app-text',
              )}
            >
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 text-danger" />
              Despesa
            </button>
            <button
              type="button"
              onClick={() => onTransactionTypeChange('INCOME')}
              className={cn(
                'flex h-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                transactionType === 'INCOME'
                  ? 'border-success-border bg-success-surface text-success-text'
                  : 'border-transparent text-app-muted hover:text-app-text',
              )}
            >
              <ArrowDownLeft aria-hidden="true" className="h-3.5 w-3.5 text-success" />
              Receita
            </button>
          </div>
        </div>

        <div className={cn(compact && isCreditCard && 'grid grid-cols-2 gap-2.5')}>
          <PurchaseSelectRow
            label="Meio de pagamento"
            value={paymentMethod}
            placeholder="Selecione o meio"
            options={paymentMethodOptions}
            leading={
              isCreditCard ? (
                <CreditCard aria-hidden="true" className="h-4 w-4 text-neutral-text" />
              ) : (
                <Wallet aria-hidden="true" className="h-4 w-4 text-neutral-text" />
              )
            }
            onChange={(value) => onPaymentMethodChange(value as PaymentMethod)}
          />

          {isCreditCard ? (
            <PurchaseSelectRow
              label="Cartão"
              value={selectedCardId}
              placeholder={loadingCards ? 'Carregando cartões...' : 'Selecione um cartão'}
              options={cards.map((card) => ({
                id: card.id,
                label: card.name,
              }))}
              leading={
                selectedCard ? (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: selectedCard.color }}
                    aria-hidden="true"
                  >
                    {selectedCard.logo}
                  </span>
                ) : (
                  <CreditCard aria-hidden="true" className="h-4 w-4 text-neutral-text" />
                )
              }
              helper={
                errorCards ||
                (!loadingCards && cards.length === 0
                  ? 'Cadastre um cartão ativo antes de registrar uma compra no crédito.'
                  : null)
              }
              disabled={loadingCards || cards.length === 0}
              onChange={onCardChange}
            />
          ) : null}
        </div>

        <div className={cn(compact && hasSubcategories && 'grid grid-cols-2 gap-2.5')}>
          <PurchaseSelectRow
            label="Categoria"
            value={selectedCategoryId}
            placeholder={
              loadingCategories
                ? 'Carregando categorias...'
                : 'Selecione uma categoria'
            }
            options={categories.map((category) => ({
              id: category.id,
              label: category.name,
            }))}
            leading={
              <CategoryIcon
                aria-hidden="true"
                className="h-4 w-4"
                style={{ color: selectedCategory?.color || defaultColor }}
              />
            }
            helper={
              errorCategories ||
              (!loadingCategories && categories.length === 0
                ? 'Cadastre uma categoria antes de registrar um lançamento.'
                : null)
            }
            disabled={loadingCategories || categories.length === 0}
            onChange={onCategoryChange}
          />

          {hasSubcategories && subcategories ? (
            <PurchaseSelectRow
              label="Subcategoria (opcional)"
              value={selectedSubcategoryId || ''}
              placeholder="Nenhuma (apenas categoria principal)"
              options={[
                { id: '', label: 'Nenhuma (apenas categoria principal)' },
                ...subcategories.map((sub) => ({
                  id: sub.id,
                  label: sub.name,
                })),
              ]}
              leading={
                <Tag
                  aria-hidden="true"
                  className="h-4 w-4"
                  style={{
                    color:
                      selectedSubcategory?.color ||
                      selectedCategory?.color ||
                      defaultColor,
                  }}
                />
              }
              disabled={loadingCategories}
              onChange={onSubcategoryChange ?? (() => {})}
            />
          ) : null}
        </div>

        {isCreditCard ? (
          <PurchaseSelectRow
            label={isRecurring ? "Primeira fatura" : "Fatura"}
            value={selectedInvoiceId}
            placeholder="Selecione a fatura"
            options={invoices.map((invoice) => ({
              id: invoice.id,
              label: invoice.label,
              detail: formatDateLabel(invoice.detail),
            }))}
            leading={<CalendarDays aria-hidden="true" className="h-4 w-4 text-neutral-text" />}
            selectedDetail={
              selectedInvoice ? formatDateLabel(selectedInvoice.detail) : undefined
            }
            helper={isRecurring ? 'Primeira cobrança projetada. As faturas seguintes serão calculadas mensalmente.' : undefined}
            disabled={invoices.length === 0}
            onChange={onInvoiceChange}
          />
        ) : null}
      </div>
    </section>
  );
}

type PurchaseSelectRowProps = {
  label: string;
  value: string;
  placeholder: string;
  options: SelectOption[];
  leading: ReactNode;
  helper?: string | null;
  selectedDetail?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

function PurchaseSelectRow({
  label,
  value,
  placeholder,
  options,
  leading,
  helper,
  selectedDetail,
  disabled = false,
  onChange,
}: PurchaseSelectRowProps) {
  return (
    <div className="space-y-1.5">
      <Label className="block text-[0.72rem] font-medium leading-none text-app-muted">
        {label}
      </Label>
      <PurchaseDesktopSelect
        ariaLabel={label}
        value={value}
        placeholder={placeholder}
        options={options}
        leading={leading}
        selectedDetail={selectedDetail}
        disabled={disabled}
        onChange={onChange}
      />
      {helper ? (
        <p className="px-0.5 text-[0.68rem] leading-4 text-app-muted">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

function normalizeIconName(icon?: string | null) {
  if (!icon) {
    return '';
  }

  return icon
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .trim();
}

function getCategoryIcon(icon?: string | null) {
  return iconByName[normalizeIconName(icon)] ?? CircleDollarSign;
}
